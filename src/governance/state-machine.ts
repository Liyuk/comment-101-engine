import { DomainStore } from '../domain/store.ts';
import type {
  ActorRole,
  AppealStatus,
  ModerationCase,
  ModerationLifecycle,
  OutboxEvent,
  OutboxEventType,
  QualityAuditRecord,
  RetractionScope,
  RiskTier,
  TransitionAuditEntry,
  VerdictSource,
  VisibilityState,
} from '../domain/types.ts';

export const ALLOWED_TRANSITIONS: Record<ModerationLifecycle, readonly ModerationLifecycle[]> = {
  submitted: ['pre_screened', 'deleted_by_user'],
  pre_screened: [
    'pending_manual',
    'public',
    'folded',
    'author_only_shadow',
    'hidden',
    'removed_by_policy',
    'deleted_by_user',
  ],
  pending_manual: [
    'public',
    'folded',
    'author_only_shadow',
    'hidden',
    'removed_by_policy',
    'deleted_by_user',
  ],
  public: [
    'folded',
    'author_only_shadow',
    'hidden',
    'deleted_by_user',
    'removed_by_policy',
    'submitted',
  ],
  folded: ['public', 'hidden', 'removed_by_policy', 'appealed', 'deleted_by_user', 'submitted'],
  author_only_shadow: [
    'public',
    'hidden',
    'removed_by_policy',
    'appealed',
    'deleted_by_user',
    'submitted',
  ],
  hidden: ['public', 'removed_by_policy', 'appealed', 'deleted_by_user', 'submitted'],
  removed_by_policy: ['appealed', 'deleted_by_user'],
  deleted_by_user: [],
  appealed: ['reinstated', 'upheld', 'deleted_by_user'],
  reinstated: [
    'public',
    'folded',
    'author_only_shadow',
    'hidden',
    'deleted_by_user',
    'removed_by_policy',
    'submitted',
  ],
  upheld: ['deleted_by_user'],
};

export function defaultVisibilityForLifecycle(lifecycle: ModerationLifecycle): VisibilityState {
  switch (lifecycle) {
    case 'submitted':
    case 'pre_screened':
    case 'pending_manual':
      return 'pending_hidden';
    case 'public':
    case 'reinstated':
      return 'public_visible';
    case 'folded':
      return 'folded_low_weight';
    case 'author_only_shadow':
      return 'author_only_shadow';
    case 'hidden':
    case 'deleted_by_user':
    case 'removed_by_policy':
    case 'appealed':
    case 'upheld':
      return 'retracted_invisible';
  }
}

export interface TransitionRequest {
  commentId: string;
  expectedVersion: number;
  toLifecycle: ModerationLifecycle;
  toVisibility?: VisibilityState;
  riskTier?: RiskTier;
  appealStatus?: AppealStatus;
  actorId: string;
  actorRole: ActorRole;
  verdictSource: VerdictSource;
  reasonCode: string;
  policyScope?: string;
  policyVersion?: string;
  modelVersion?: string;
  confidence?: number;
  matchedRuleIds?: string[];
  matchedSpans?: string[];
  evidenceRefs?: string[];
  occurredAt?: string;
}

export interface TransitionResult {
  accepted: boolean;
  code:
    | 'OK'
    | 'COMMENT_NOT_FOUND'
    | 'STALE_VERSION_MISMATCH'
    | 'INVALID_STATE_TRANSITION';
  message: string;
  moderationCase?: ModerationCase;
  auditEntry?: TransitionAuditEntry;
  outboxEvent?: OutboxEvent;
}

export class ModerationStateMachine {
  private readonly store: DomainStore;

  constructor(store: DomainStore) {
    this.store = store;
  }

  transition(req: TransitionRequest): TransitionResult {
    const modCase = this.store.moderationCases.get(req.commentId);
    const comment = this.store.comments.get(req.commentId);
    if (!modCase || !comment) {
      return {
        accepted: false,
        code: 'COMMENT_NOT_FOUND',
        message: `Comment or ModerationCase ${req.commentId} not found.`,
      };
    }

    const now = req.occurredAt ?? new Date().toISOString();
    const targetVisibility = req.toVisibility ?? defaultVisibilityForLifecycle(req.toLifecycle);

    // 1. Optimistic version check — rejects delayed async callbacks or stale moderator clicks
    if (req.expectedVersion !== comment.version || req.expectedVersion !== modCase.objectVersion) {
      const rejectedEntry: TransitionAuditEntry = {
        transitionId: this.store.nextId('trn'),
        objectVersion: req.expectedVersion,
        fromLifecycle: modCase.lifecycle,
        toLifecycle: req.toLifecycle,
        fromVisibility: modCase.visibility,
        toVisibility: targetVisibility,
        actorId: req.actorId,
        actorRole: req.actorRole,
        verdictSource: req.verdictSource,
        reasonCode: req.reasonCode,
        policyVersion: req.policyVersion ?? modCase.policyVersion,
        modelVersion: req.modelVersion,
        evidenceRefs: req.evidenceRefs ?? [],
        occurredAt: now,
        accepted: false,
        rejectionReason: `STALE_VERSION_MISMATCH: expectedVersion=${req.expectedVersion}, currentVersion=${comment.version}`,
      };
      modCase.rejectedCallbacks.push(rejectedEntry);
      modCase.updatedAt = now;
      return {
        accepted: false,
        code: 'STALE_VERSION_MISMATCH',
        message: rejectedEntry.rejectionReason!,
        moderationCase: modCase,
        auditEntry: rejectedEntry,
      };
    }

    // 2. Allowed state transition matrix check
    const allowedTargets = ALLOWED_TRANSITIONS[modCase.lifecycle];
    if (!allowedTargets.includes(req.toLifecycle)) {
      const rejectedEntry: TransitionAuditEntry = {
        transitionId: this.store.nextId('trn'),
        objectVersion: req.expectedVersion,
        fromLifecycle: modCase.lifecycle,
        toLifecycle: req.toLifecycle,
        fromVisibility: modCase.visibility,
        toVisibility: targetVisibility,
        actorId: req.actorId,
        actorRole: req.actorRole,
        verdictSource: req.verdictSource,
        reasonCode: req.reasonCode,
        policyVersion: req.policyVersion ?? modCase.policyVersion,
        modelVersion: req.modelVersion,
        evidenceRefs: req.evidenceRefs ?? [],
        occurredAt: now,
        accepted: false,
        rejectionReason: `INVALID_STATE_TRANSITION: ${modCase.lifecycle} -> ${req.toLifecycle} is not permitted`,
      };
      modCase.rejectedCallbacks.push(rejectedEntry);
      modCase.updatedAt = now;
      return {
        accepted: false,
        code: 'INVALID_STATE_TRANSITION',
        message: rejectedEntry.rejectionReason!,
        moderationCase: modCase,
        auditEntry: rejectedEntry,
      };
    }

    // 3. Apply valid transition
    const fromLifecycle = modCase.lifecycle;
    const fromVisibility = modCase.visibility;

    modCase.lifecycle = req.toLifecycle;
    modCase.visibility = targetVisibility;
    if (req.riskTier) modCase.riskTier = req.riskTier;
    if (req.appealStatus) {
      modCase.appealStatus = req.appealStatus;
    } else if (req.toLifecycle === 'appealed') {
      modCase.appealStatus = 'open';
    } else if (req.toLifecycle === 'reinstated') {
      modCase.appealStatus = 'reinstated';
    } else if (req.toLifecycle === 'upheld') {
      modCase.appealStatus = 'upheld';
    }

    modCase.verdictSource = req.verdictSource;
    if (req.policyScope) modCase.policyScope = req.policyScope;
    if (req.policyVersion) modCase.policyVersion = req.policyVersion;
    if (req.modelVersion) modCase.modelVersion = req.modelVersion;
    if (req.confidence !== undefined) modCase.confidence = req.confidence;
    if (req.matchedRuleIds) modCase.matchedRuleIds = [...req.matchedRuleIds];
    if (req.matchedSpans) modCase.matchedSpans = [...req.matchedSpans];
    if (req.evidenceRefs && req.evidenceRefs.length > 0) {
      modCase.evidenceRefs = [...new Set([...modCase.evidenceRefs, ...req.evidenceRefs])];
    }
    modCase.updatedAt = now;

    if (req.toLifecycle === 'deleted_by_user' || req.toLifecycle === 'removed_by_policy') {
      comment.provenance.trainingEligibility = 'retracted';
    }

    const auditEntry: TransitionAuditEntry = {
      transitionId: this.store.nextId('trn'),
      objectVersion: comment.version,
      fromLifecycle,
      toLifecycle: req.toLifecycle,
      fromVisibility,
      toVisibility: targetVisibility,
      actorId: req.actorId,
      actorRole: req.actorRole,
      verdictSource: req.verdictSource,
      reasonCode: req.reasonCode,
      policyVersion: modCase.policyVersion,
      modelVersion: modCase.modelVersion,
      evidenceRefs: req.evidenceRefs ?? [],
      occurredAt: now,
      accepted: true,
    };
    modCase.transitionLog.push(auditEntry);

    // 4. Emit versioned Outbox event when visibility or public/retraction status changes
    let outboxEvent: OutboxEvent | undefined;
    const outboxMeta = this.classifyOutboxEffect(fromLifecycle, fromVisibility, req.toLifecycle, targetVisibility);
    if (outboxMeta) {
      outboxEvent = this.store.appendOutboxEvent({
        commentId: comment.id,
        targetType: comment.targetType,
        targetId: comment.targetId,
        objectVersion: comment.version,
        eventType: outboxMeta.eventType,
        retractionScope: outboxMeta.retractionScope,
        occurredAt: now,
        payload: {
          body: comment.body,
          authorId: comment.authorId,
          authorName: comment.authorName,
          lifecycle: req.toLifecycle,
          visibility: targetVisibility,
          reasonCode: req.reasonCode,
          visitedAt: comment.extension?.visitedAt,
        },
      });
    }

    return {
      accepted: true,
      code: 'OK',
      message: `Transitioned ${comment.id}@v${comment.version}: ${fromLifecycle} -> ${req.toLifecycle}`,
      moderationCase: modCase,
      auditEntry,
      outboxEvent,
    };
  }

  userDeleteComment(params: {
    commentId: string;
    expectedVersion: number;
    actorId: string;
    reasonCode?: string;
    occurredAt?: string;
  }): TransitionResult {
    const comment = this.store.comments.get(params.commentId);
    if (comment && comment.authorId !== params.actorId) {
      return {
        accepted: false,
        code: 'INVALID_STATE_TRANSITION',
        message: `Actor ${params.actorId} is not the comment author (${comment.authorId}).`,
      };
    }
    return this.transition({
      commentId: params.commentId,
      expectedVersion: params.expectedVersion,
      toLifecycle: 'deleted_by_user',
      toVisibility: 'retracted_invisible',
      actorId: params.actorId,
      actorRole: 'author',
      verdictSource: 'user_action',
      reasonCode: params.reasonCode ?? 'author_deleted',
      occurredAt: params.occurredAt,
    });
  }

  fileAppeal(params: {
    commentId: string;
    expectedVersion: number;
    authorId: string;
    reasonCode: string;
    evidenceRefs?: string[];
    occurredAt?: string;
  }): TransitionResult {
    return this.transition({
      commentId: params.commentId,
      expectedVersion: params.expectedVersion,
      toLifecycle: 'appealed',
      actorId: params.authorId,
      actorRole: 'author',
      verdictSource: 'user_action',
      reasonCode: params.reasonCode,
      evidenceRefs: params.evidenceRefs,
      occurredAt: params.occurredAt,
    });
  }

  resolveAppeal(params: {
    commentId: string;
    expectedVersion: number;
    reviewerId: string;
    decision: 'reinstate' | 'uphold';
    reasonCode: string;
    evidenceRefs?: string[];
    occurredAt?: string;
  }): TransitionResult {
    const toLifecycle: ModerationLifecycle =
      params.decision === 'reinstate' ? 'reinstated' : 'upheld';
    return this.transition({
      commentId: params.commentId,
      expectedVersion: params.expectedVersion,
      toLifecycle,
      toVisibility: params.decision === 'reinstate' ? 'public_visible' : 'retracted_invisible',
      appealStatus: params.decision === 'reinstate' ? 'reinstated' : 'upheld',
      actorId: params.reviewerId,
      actorRole: 'reviewer_l2',
      verdictSource: 'human_secondary_review',
      reasonCode: params.reasonCode,
      evidenceRefs: params.evidenceRefs,
      occurredAt: params.occurredAt,
    });
  }

  /**
   * Opens an evidence-backed merchant dispute WITHOUT hiding the negative review.
   * Implements Comment-101 Governance §2 ("merchant complaints open review cases,
   * never directly hide negative reviews").
   */
  fileMerchantDispute(params: {
    commentId: string;
    expectedVersion: number;
    merchantId: string;
    reason: string;
    evidenceUrls?: string[];
    occurredAt?: string;
  }): TransitionResult {
    const modCase = this.store.moderationCases.get(params.commentId);
    const comment = this.store.comments.get(params.commentId);
    if (!modCase || !comment) {
      return {
        accepted: false,
        code: 'COMMENT_NOT_FOUND',
        message: `Comment ${params.commentId} not found.`,
      };
    }
    if (params.expectedVersion !== comment.version) {
      return {
        accepted: false,
        code: 'STALE_VERSION_MISMATCH',
        message: `Expected version ${params.expectedVersion}, actual ${comment.version}.`,
      };
    }
    if (modCase.lifecycle !== 'public' && modCase.lifecycle !== 'reinstated') {
      return {
        accepted: false,
        code: 'INVALID_STATE_TRANSITION',
        message: `Merchant dispute requires public/reinstated state, got ${modCase.lifecycle}.`,
      };
    }

    const now = params.occurredAt ?? new Date().toISOString();
    const prevVisibility = modCase.visibility;
    modCase.merchantDispute = {
      disputeId: this.store.nextId('disp'),
      merchantId: params.merchantId,
      reason: params.reason,
      evidenceUrls: params.evidenceUrls ?? [],
      filedAt: now,
      status: 'open',
    };
    modCase.visibility = 'merchant_disputed_visible';
    modCase.updatedAt = now;

    const entry: TransitionAuditEntry = {
      transitionId: this.store.nextId('trn'),
      objectVersion: comment.version,
      fromLifecycle: modCase.lifecycle,
      toLifecycle: modCase.lifecycle,
      fromVisibility: prevVisibility,
      toVisibility: 'merchant_disputed_visible',
      actorId: params.merchantId,
      actorRole: 'merchant',
      verdictSource: 'user_action',
      reasonCode: `merchant_dispute_filed:${params.reason}`,
      policyVersion: modCase.policyVersion,
      evidenceRefs: params.evidenceUrls ?? [],
      occurredAt: now,
      accepted: true,
    };
    modCase.transitionLog.push(entry);

    return {
      accepted: true,
      code: 'OK',
      message: 'Merchant dispute opened; review remains visible pending evidence check.',
      moderationCase: modCase,
      auditEntry: entry,
    };
  }

  resolveMerchantDispute(params: {
    commentId: string;
    expectedVersion: number;
    reviewerId: string;
    outcome: 'dismiss_keep_review' | 'uphold_remove_review';
    reasonCode: string;
    occurredAt?: string;
  }): TransitionResult {
    const modCase = this.store.moderationCases.get(params.commentId);
    if (!modCase || !modCase.merchantDispute) {
      return {
        accepted: false,
        code: 'COMMENT_NOT_FOUND',
        message: `Merchant dispute for ${params.commentId} not found.`,
      };
    }
    if (params.outcome === 'dismiss_keep_review') {
      const now = params.occurredAt ?? new Date().toISOString();
      const prevVis = modCase.visibility;
      modCase.merchantDispute.status = 'dismissed';
      modCase.visibility = 'public_visible';
      modCase.updatedAt = now;
      const entry: TransitionAuditEntry = {
        transitionId: this.store.nextId('trn'),
        objectVersion: modCase.objectVersion,
        fromLifecycle: modCase.lifecycle,
        toLifecycle: modCase.lifecycle,
        fromVisibility: prevVis,
        toVisibility: 'public_visible',
        actorId: params.reviewerId,
        actorRole: 'reviewer_l2',
        verdictSource: 'human_secondary_review',
        reasonCode: params.reasonCode,
        policyVersion: modCase.policyVersion,
        evidenceRefs: [],
        occurredAt: now,
        accepted: true,
      };
      modCase.transitionLog.push(entry);
      return {
        accepted: true,
        code: 'OK',
        message: 'Merchant dispute dismissed; authentic review remains public.',
        moderationCase: modCase,
        auditEntry: entry,
      };
    }

    modCase.merchantDispute.status = 'upheld';
    return this.transition({
      commentId: params.commentId,
      expectedVersion: params.expectedVersion,
      toLifecycle: 'removed_by_policy',
      toVisibility: 'retracted_invisible',
      actorId: params.reviewerId,
      actorRole: 'reviewer_l2',
      verdictSource: 'human_secondary_review',
      reasonCode: params.reasonCode,
      occurredAt: params.occurredAt,
    });
  }

  recordQualityAudit(params: {
    commentId: string;
    auditorId: string;
    falsePositive: boolean;
    falseNegative: boolean;
    notes: string;
    auditedAt?: string;
  }): QualityAuditRecord | null {
    const modCase = this.store.moderationCases.get(params.commentId);
    if (!modCase) return null;
    const record: QualityAuditRecord = {
      auditedAt: params.auditedAt ?? new Date().toISOString(),
      stratum: modCase.lifecycle,
      auditorId: params.auditorId,
      falsePositive: params.falsePositive,
      falseNegative: params.falseNegative,
      notes: params.notes,
    };
    modCase.aiQualityAudit = record;
    return record;
  }

  /**
   * Independent stratified AI Quality Sampling across ALL outcome strata
   * (public, folded, author_only_shadow, hidden, removed_by_policy, reinstated, upheld),
   * never sampling only approved comments.
   */
  summarizeStratifiedAudits(): {
    strataCounts: Record<string, number>;
    auditedTotal: number;
    falsePositives: number;
    falseNegatives: number;
    falsePositiveRate: number;
    falseNegativeRate: number;
  } {
    const strataCounts: Record<string, number> = {};
    let auditedTotal = 0;
    let falsePositives = 0;
    let falseNegatives = 0;

    for (const modCase of this.store.moderationCases.values()) {
      strataCounts[modCase.lifecycle] = (strataCounts[modCase.lifecycle] ?? 0) + 1;
      if (modCase.aiQualityAudit) {
        auditedTotal += 1;
        if (modCase.aiQualityAudit.falsePositive) falsePositives += 1;
        if (modCase.aiQualityAudit.falseNegative) falseNegatives += 1;
      }
    }

    return {
      strataCounts,
      auditedTotal,
      falsePositives,
      falseNegatives,
      falsePositiveRate: auditedTotal > 0 ? falsePositives / auditedTotal : 0,
      falseNegativeRate: auditedTotal > 0 ? falseNegatives / auditedTotal : 0,
    };
  }

  private classifyOutboxEffect(
    fromLifecycle: ModerationLifecycle,
    fromVisibility: VisibilityState,
    toLifecycle: ModerationLifecycle,
    toVisibility: VisibilityState,
  ): { eventType: OutboxEventType; retractionScope: RetractionScope } | null {
    if (toLifecycle === 'deleted_by_user') {
      return { eventType: 'comment_deleted', retractionScope: 'full_retract' };
    }
    if (toLifecycle === 'reinstated') {
      return { eventType: 'comment_reinstated', retractionScope: 'recompute_update' };
    }
    if (toLifecycle === 'public' && toVisibility === 'public_visible') {
      return { eventType: 'comment_published', retractionScope: 'none' };
    }
    if (toLifecycle === 'folded') {
      return { eventType: 'comment_folded', retractionScope: 'recompute_update' };
    }
    if (
      toLifecycle === 'author_only_shadow' ||
      toLifecycle === 'hidden' ||
      toLifecycle === 'removed_by_policy' ||
      toLifecycle === 'upheld'
    ) {
      const wasVisible =
        fromLifecycle === 'public' ||
        fromLifecycle === 'reinstated' ||
        fromLifecycle === 'folded' ||
        fromVisibility === 'public_visible' ||
        fromVisibility === 'merchant_disputed_visible';
      if (wasVisible || toLifecycle === 'removed_by_policy' || toLifecycle === 'hidden') {
        return { eventType: 'comment_retracted', retractionScope: 'full_retract' };
      }
    }
    return null;
  }
}
