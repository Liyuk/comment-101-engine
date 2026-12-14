import { DomainStore, type CreateCommentInput, type ToggleReactionInput } from './domain/store.ts';
import type {
  CommentObject,
  ModerationCase,
  ModerationLifecycle,
  OutboxEvent,
} from './domain/types.ts';
import {
  AntiManipulationEngine,
  DualZoneLexiconEngine,
  MockMLClassifier,
  type ClassifierVerdict,
  type ModerationClassifier,
} from './governance/risk.ts';
import {
  defaultVisibilityForLifecycle,
  ModerationStateMachine,
  type TransitionResult,
} from './governance/state-machine.ts';
import {
  HotThreadReadService,
  ModerationCircuitBreaker,
  ShardedCounterStore,
  type ScreenedDecision,
} from './runtime/hot-thread.ts';
import { OutboxPropagator, type ProjectionDeliveryMetric } from './pipeline/propagation.ts';

export interface CommentEngineOptions {
  classifier?: ModerationClassifier;
  lexicon?: DualZoneLexiconEngine;
  shardCount?: number;
  failureThreshold?: number;
  latencyBudgetMs?: number;
}

export class CommentEngine {
  readonly store: DomainStore;
  readonly lexicon: DualZoneLexiconEngine;
  classifier: ModerationClassifier;
  readonly stateMachine: ModerationStateMachine;
  readonly antiManipulation: AntiManipulationEngine;
  readonly counters: ShardedCounterStore;
  readonly readService: HotThreadReadService;
  readonly circuitBreaker: ModerationCircuitBreaker;
  readonly propagator: OutboxPropagator;

  constructor(options?: CommentEngineOptions) {
    this.store = new DomainStore();
    this.lexicon = options?.lexicon ?? new DualZoneLexiconEngine();
    this.classifier = options?.classifier ?? new MockMLClassifier(this.lexicon);
    this.stateMachine = new ModerationStateMachine(this.store);
    this.antiManipulation = new AntiManipulationEngine();
    this.counters = new ShardedCounterStore(options?.shardCount ?? 8);
    this.readService = new HotThreadReadService(this.store, this.counters);
    this.circuitBreaker = new ModerationCircuitBreaker({
      failureThreshold: options?.failureThreshold ?? 2,
      latencyBudgetMs: options?.latencyBudgetMs ?? 150,
    });
    this.propagator = new OutboxPropagator(this.store, this.readService, this.counters);
  }

  async submitAndScreenComment(
    input: CreateCommentInput,
    options?: { autoPropagate?: boolean },
  ): Promise<{
    comment: CommentObject;
    moderationCase: ModerationCase;
    screening: ScreenedDecision;
    transition: TransitionResult;
    outboxEvents: OutboxEvent[];
    projectionMetrics: ProjectionDeliveryMetric[];
    deduplicated: boolean;
  }> {
    const created = this.store.createComment(input);
    const autoPropagate = options?.autoPropagate ?? true;

    if (created.deduplicated) {
      const dummyVerdict: ClassifierVerdict = {
        classifierName: this.classifier.name,
        modelVersion: this.classifier.modelVersion,
        categories: ['idempotent_replay'],
        riskScore: 0,
        confidence: 1,
        recommendedLifecycle: created.moderationCase.lifecycle,
        recommendedVisibility: created.moderationCase.visibility,
        recommendedRiskTier: created.moderationCase.riskTier,
        lexiconEvaluation: this.lexicon.evaluate({
          body: created.comment.body,
          surface: created.comment.surface,
        }),
        latencyMs: 0,
        degraded: false,
      };
      return {
        comment: created.comment,
        moderationCase: created.moderationCase,
        screening: {
          verdict: dummyVerdict,
          circuitState: this.circuitBreaker.state,
          degradationPolicyApplied: 'normal',
          needsAsyncAudit: false,
        },
        transition: {
          accepted: true,
          code: 'OK',
          message: 'Idempotent replay',
          moderationCase: created.moderationCase,
        },
        outboxEvents: [created.outboxEvent],
        projectionMetrics: [],
        deduplicated: true,
      };
    }

    const now = input.createdAt ?? new Date().toISOString();
    const hasVerified =
      created.comment.provenance.experienceEvidence === 'verified_visit' ||
      created.comment.provenance.experienceEvidence === 'verified_order';

    const screening = await this.circuitBreaker.screen(this.classifier, {
      commentId: created.comment.id,
      body: created.comment.body,
      surface: created.comment.surface,
      authorTier: created.comment.authorTier,
      hasVerifiedVisitOrOrder: hasVerified,
      nowIso: now,
    });

    // Step 1: submitted -> pre_screened
    const preScreenTransition = this.stateMachine.transition({
      commentId: created.comment.id,
      expectedVersion: created.comment.version,
      toLifecycle: 'pre_screened',
      toVisibility: 'pending_hidden',
      riskTier: screening.verdict.recommendedRiskTier,
      actorId: screening.verdict.classifierName,
      actorRole: 'classifier',
      verdictSource: 'auto_screen',
      reasonCode: `auto_screen:${screening.degradationPolicyApplied}`,
      policyScope: screening.verdict.lexiconEvaluation.policyScope,
      policyVersion: screening.verdict.lexiconEvaluation.policyVersion,
      modelVersion: screening.verdict.modelVersion,
      confidence: screening.verdict.confidence,
      matchedRuleIds: screening.verdict.lexiconEvaluation.hits.map((h) => h.ruleId),
      matchedSpans: screening.verdict.lexiconEvaluation.hits.map((h) => h.matchedSpan),
      occurredAt: now,
    });

    // Step 2: pre_screened -> target lifecycle (public | pending_manual | author_only_shadow | removed_by_policy)
    const targetLifecycle: ModerationLifecycle = screening.verdict.recommendedLifecycle;
    const finalTransition = this.stateMachine.transition({
      commentId: created.comment.id,
      expectedVersion: created.comment.version,
      toLifecycle: targetLifecycle,
      toVisibility: screening.verdict.recommendedVisibility,
      riskTier: screening.verdict.recommendedRiskTier,
      actorId:
        targetLifecycle === 'public'
          ? 'auto_gate'
          : screening.verdict.classifierName,
      actorRole: 'system',
      verdictSource: 'auto_screen',
      reasonCode:
        screening.verdict.lexiconEvaluation.discourseClassification,
      policyScope: screening.verdict.lexiconEvaluation.policyScope,
      policyVersion: screening.verdict.lexiconEvaluation.policyVersion,
      modelVersion: screening.verdict.modelVersion,
      confidence: screening.verdict.confidence,
      matchedRuleIds: screening.verdict.lexiconEvaluation.hits.map((h) => h.ruleId),
      matchedSpans: screening.verdict.lexiconEvaluation.hits.map((h) => h.matchedSpan),
      occurredAt: now,
    });

    const outboxEvents = [created.outboxEvent];
    if (preScreenTransition.outboxEvent) outboxEvents.push(preScreenTransition.outboxEvent);
    if (finalTransition.outboxEvent) outboxEvents.push(finalTransition.outboxEvent);

    const projectionMetrics = autoPropagate ? this.propagator.propagatePending() : [];

    return {
      comment: created.comment,
      moderationCase: created.moderationCase,
      screening,
      transition: finalTransition,
      outboxEvents,
      projectionMetrics,
      deduplicated: false,
    };
  }

  async editAndRescreenComment(params: {
    commentId: string;
    expectedVersion: number;
    editorId: string;
    newBody: string;
    reason?: string;
    extension?: CommentObject['extension'];
    editedAt?: string;
    autoPropagate?: boolean;
  }): Promise<{
    comment: CommentObject;
    screening: ScreenedDecision;
    transition: TransitionResult;
    projectionMetrics: ProjectionDeliveryMetric[];
  }> {
    const edited = this.store.editComment({
      commentId: params.commentId,
      expectedVersion: params.expectedVersion,
      editorId: params.editorId,
      newBody: params.newBody,
      reason: params.reason,
      extension: params.extension,
      editedAt: params.editedAt,
    });

    // Propagate edit retraction first if autoPropagate enabled (ensures old claim is scrubbed while reviewing)
    const projectionMetrics: ProjectionDeliveryMetric[] = [];
    if (params.autoPropagate ?? true) {
      projectionMetrics.push(...this.propagator.propagatePending());
    }

    const now = params.editedAt ?? new Date().toISOString();
    const hasVerified =
      edited.comment.provenance.experienceEvidence === 'verified_visit' ||
      edited.comment.provenance.experienceEvidence === 'verified_order';

    const screening = await this.circuitBreaker.screen(this.classifier, {
      commentId: edited.comment.id,
      body: edited.comment.body,
      surface: edited.comment.surface,
      authorTier: edited.comment.authorTier,
      hasVerifiedVisitOrOrder: hasVerified,
      nowIso: now,
    });

    this.stateMachine.transition({
      commentId: edited.comment.id,
      expectedVersion: edited.comment.version,
      toLifecycle: 'pre_screened',
      toVisibility: 'pending_hidden',
      riskTier: screening.verdict.recommendedRiskTier,
      actorId: screening.verdict.classifierName,
      actorRole: 'classifier',
      verdictSource: 'auto_screen',
      reasonCode: 'edit_rescreen',
      policyScope: screening.verdict.lexiconEvaluation.policyScope,
      policyVersion: screening.verdict.lexiconEvaluation.policyVersion,
      modelVersion: screening.verdict.modelVersion,
      confidence: screening.verdict.confidence,
      occurredAt: now,
    });

    const transition = this.stateMachine.transition({
      commentId: edited.comment.id,
      expectedVersion: edited.comment.version,
      toLifecycle: screening.verdict.recommendedLifecycle,
      toVisibility:
        screening.verdict.recommendedVisibility ??
        defaultVisibilityForLifecycle(screening.verdict.recommendedLifecycle),
      riskTier: screening.verdict.recommendedRiskTier,
      actorId: 'auto_gate',
      actorRole: 'system',
      verdictSource: 'auto_screen',
      reasonCode: screening.verdict.lexiconEvaluation.discourseClassification,
      policyScope: screening.verdict.lexiconEvaluation.policyScope,
      policyVersion: screening.verdict.lexiconEvaluation.policyVersion,
      modelVersion: screening.verdict.modelVersion,
      confidence: screening.verdict.confidence,
      occurredAt: now,
    });

    if (params.autoPropagate ?? true) {
      projectionMetrics.push(...this.propagator.propagatePending());
    }

    return {
      comment: edited.comment,
      screening,
      transition,
      projectionMetrics,
    };
  }

  toggleReaction(
    input: ToggleReactionInput,
    options?: { autoPropagate?: boolean },
  ): {
    shardId: number;
    delta: -1 | 0 | 1;
    deduplicated: boolean;
  } {
    const res = this.store.toggleReaction(input);
    let shardId = 0;
    if (res.delta !== 0) {
      shardId = this.counters.applyReactionDelta({
        targetType: input.targetType,
        targetId: input.targetId,
        reactionType: input.reactionType,
        userId: input.userId,
        delta: res.delta,
        quarantined: input.quarantined,
        nowIso: input.occurredAt,
      });
    }
    if (options?.autoPropagate ?? true) {
      this.propagator.propagatePending();
    }
    return {
      shardId,
      delta: res.delta,
      deduplicated: res.deduplicated,
    };
  }

  runBehavioralManipulationAudit(targetId: string, nowIso?: string) {
    const allComments = [...this.store.comments.values()];
    const targetComments = allComments.filter((c) => c.targetId === targetId);
    const brigading = this.antiManipulation.detectBurstBrigading({
      targetId,
      comments: allComments,
    });
    const nearDuplicates = this.antiManipulation.detectNearDuplicates({
      comments: targetComments,
    });
    const voteRings = this.antiManipulation.detectVoteRings({
      reactions: [...this.store.userReactions.values()],
      comments: this.store.comments,
    });

    // Quarantine detected vote-ring reactions and rebuild sharded counters cleanly
    if (voteRings.quarantinedReactionKeys.length > 0) {
      const qSet = new Set(voteRings.quarantinedReactionKeys);
      for (const reaction of this.store.userReactions.values()) {
        if (qSet.has(reaction.reactionKey)) {
          reaction.quarantined = true;
        }
      }
      this.counters.rebuildFromAuthoritative(
        this.store.userReactions.values(),
        this.store.relations.values(),
        this.store.moderationCases,
        nowIso,
      );
      this.readService.invalidateTarget('place', targetId);
    }

    return {
      brigading,
      nearDuplicates,
      voteRings,
    };
  }
}
