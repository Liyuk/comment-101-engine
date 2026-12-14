import {
  computeContentHash,
  normalizeText,
  type CommentObject,
  type CommentRelation,
  type CommentRevision,
  type InteractionEvent,
  type ModerationCase,
  type OutboxEvent,
  type OutboxEventType,
  type PoiContextExtension,
  type ProvenanceMetadata,
  type ReactionType,
  type RetractionScope,
  type TargetEntity,
  type TargetType,
  type UserReaction,
} from './types.ts';

export class DomainInvariantError extends Error {
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'DomainInvariantError';
    this.code = code;
    this.details = details;
  }
}

export interface CreateCommentInput {
  id?: string;
  targetType: TargetType;
  targetId: string;
  authorId: string;
  authorName: string;
  authorTier?: CommentObject['authorTier'];
  body: string;
  locale?: CommentObject['locale'];
  parentId?: string | null;
  replyToCommentId?: string | null;
  replyToUserId?: string | null;
  flattenDeepRepliesToRoot?: boolean;
  provenance?: Partial<ProvenanceMetadata>;
  extension?: PoiContextExtension;
  idempotencyKey: string;
  createdAt?: string;
}

export interface ToggleReactionInput {
  userId: string;
  targetType: TargetType;
  targetId: string;
  reactionType: ReactionType;
  active: boolean;
  idempotencyKey: string;
  impressionId?: string;
  position?: number;
  sortMode?: InteractionEvent['sortMode'];
  channel?: InteractionEvent['channel'];
  quarantined?: boolean;
  occurredAt?: string;
}

export function targetKey(targetType: TargetType, targetId: string): string {
  return `${targetType}:${targetId}`;
}

export function reactionStorageKey(
  userId: string,
  targetType: TargetType,
  targetId: string,
  reactionType: ReactionType,
): string {
  return `${userId}:${targetType}:${targetId}:${reactionType}`;
}

export class DomainStore {
  readonly targets = new Map<string, TargetEntity>();
  readonly comments = new Map<string, CommentObject>();
  readonly relations = new Map<string, CommentRelation>();
  readonly moderationCases = new Map<string, ModerationCase>();
  readonly userReactions = new Map<string, UserReaction>();
  readonly interactionEvents: InteractionEvent[] = [];
  readonly outboxEvents: OutboxEvent[] = [];
  readonly idempotencyComments = new Map<string, string>();
  readonly idempotencyReactions = new Map<string, UserReaction>();

  private seqCounter = 0;
  private idCounter = 0;

  nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter.toString().padStart(5, '0')}`;
  }

  registerTarget(target: TargetEntity): void {
    this.targets.set(targetKey(target.targetType, target.targetId), target);
  }

  getTarget(targetType: TargetType, targetId: string): TargetEntity | undefined {
    return this.targets.get(targetKey(targetType, targetId));
  }

  appendOutboxEvent(
    params: {
      commentId: string;
      targetType: TargetType;
      targetId: string;
      objectVersion: number;
      eventType: OutboxEventType;
      retractionScope: RetractionScope;
      occurredAt: string;
      payload: OutboxEvent['payload'];
    },
  ): OutboxEvent {
    this.seqCounter += 1;
    const evt: OutboxEvent = {
      eventId: `evt_${this.seqCounter.toString().padStart(6, '0')}`,
      seq: this.seqCounter,
      commentId: params.commentId,
      targetType: params.targetType,
      targetId: params.targetId,
      objectVersion: params.objectVersion,
      eventType: params.eventType,
      retractionScope: params.retractionScope,
      occurredAt: params.occurredAt,
      payload: params.payload,
    };
    this.outboxEvents.push(evt);
    return evt;
  }

  createComment(input: CreateCommentInput): {
    comment: CommentObject;
    relation: CommentRelation;
    moderationCase: ModerationCase;
    outboxEvent: OutboxEvent;
    deduplicated: boolean;
  } {
    const existingId = this.idempotencyComments.get(input.idempotencyKey);
    if (existingId) {
      const comment = this.comments.get(existingId);
      const relation = this.relations.get(existingId);
      const moderationCase = this.moderationCases.get(existingId);
      if (comment && relation && moderationCase) {
        const lastEvt = this.outboxEvents.find((e) => e.commentId === existingId) ?? this.outboxEvents[this.outboxEvents.length - 1]!;
        return {
          comment,
          relation,
          moderationCase,
          outboxEvent: lastEvt,
          deduplicated: true,
        };
      }
    }

    const target = this.getTarget(input.targetType, input.targetId);
    if (!target) {
      throw new DomainInvariantError(
        'TARGET_NOT_FOUND',
        `Target ${input.targetType}:${input.targetId} does not exist.`,
      );
    }
    if (target.status === 'takedown') {
      throw new DomainInvariantError(
        'TARGET_TAKEDOWN',
        `Target ${input.targetType}:${input.targetId} is taken down and closed to comments.`,
      );
    }
    if (target.status === 'merged' && target.mergedIntoId) {
      throw new DomainInvariantError(
        'TARGET_MERGED',
        `Target ${input.targetId} was merged into ${target.mergedIntoId}; write to canonical target instead.`,
        { mergedIntoId: target.mergedIntoId },
      );
    }

    const trimmedBody = input.body.trim();
    if (!trimmedBody) {
      throw new DomainInvariantError('EMPTY_BODY', 'Comment body cannot be empty.');
    }

    const commentId = input.id ?? this.nextId('cmt');
    if (this.comments.has(commentId)) {
      throw new DomainInvariantError('DUPLICATE_COMMENT_ID', `Comment ID ${commentId} already exists.`);
    }

    // Resolve relation & enforce maxReplyDepth
    let parentId: string | null = input.parentId ?? null;
    let rootId = commentId;
    let depth = 0;
    let replyToCommentId: string | null = input.replyToCommentId ?? parentId;
    let replyToUserId: string | null = input.replyToUserId ?? null;

    if (parentId) {
      const parentRelation = this.relations.get(parentId);
      const parentComment = this.comments.get(parentId);
      if (!parentRelation || !parentComment) {
        throw new DomainInvariantError('PARENT_NOT_FOUND', `Parent comment ${parentId} not found.`);
      }
      if (
        parentComment.targetType !== input.targetType ||
        parentComment.targetId !== input.targetId
      ) {
        throw new DomainInvariantError(
          'PARENT_TARGET_MISMATCH',
          `Parent comment ${parentId} belongs to a different target.`,
        );
      }

      if (!replyToUserId) {
        replyToUserId = parentComment.authorId;
      }

      if (parentRelation.depth + 1 > target.maxReplyDepth) {
        if (input.flattenDeepRepliesToRoot && target.maxReplyDepth >= 1) {
          // Enforce depth=1 indentation while preserving exact replyToCommentId & replyToUserId
          rootId = parentRelation.rootId;
          parentId = parentRelation.rootId;
          depth = 1;
        } else {
          throw new DomainInvariantError(
            'REPLY_DEPTH_EXCEEDED',
            `Reply depth ${parentRelation.depth + 1} exceeds target maxReplyDepth (${target.maxReplyDepth}).`,
            { maxReplyDepth: target.maxReplyDepth, attemptedDepth: parentRelation.depth + 1 },
          );
        }
      } else {
        rootId = parentRelation.rootId;
        depth = parentRelation.depth + 1;
      }
    }

    const now = input.createdAt ?? new Date().toISOString();
    const normalizedBody = normalizeText(trimmedBody);
    const contentHash = computeContentHash(normalizedBody);

    const provenance: ProvenanceMetadata = {
      authorshipMode: input.provenance?.authorshipMode ?? 'human',
      experienceEvidence: input.provenance?.experienceEvidence ?? 'self_reported',
      provenanceSource: input.provenance?.provenanceSource ?? 'web_client',
      labelConfidence: input.provenance?.labelConfidence ?? 0.95,
      policyVersion: input.provenance?.policyVersion ?? 'policy-2026.12',
      trainingEligibility: input.provenance?.trainingEligibility ?? 'opted_out',
    };

    const initialRevision: CommentRevision = {
      version: 1,
      body: trimmedBody,
      normalizedBody,
      contentHash,
      editorId: input.authorId,
      editedAt: now,
      reason: 'initial_submission',
      extension: input.extension ? { ...input.extension } : undefined,
    };

    const comment: CommentObject = {
      id: commentId,
      targetType: input.targetType,
      targetId: input.targetId,
      authorId: input.authorId,
      authorName: input.authorName,
      authorTier: input.authorTier ?? 'regular',
      surface: target.surface,
      body: trimmedBody,
      normalizedBody,
      contentHash,
      locale: input.locale ?? 'bilingual',
      version: 1,
      revisions: [initialRevision],
      provenance,
      extension: input.extension ? { ...input.extension } : undefined,
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    const relation: CommentRelation = {
      commentId,
      targetType: input.targetType,
      targetId: input.targetId,
      rootId,
      parentId,
      replyToCommentId,
      replyToUserId,
      depth,
      pinned: false,
    };

    const moderationCase: ModerationCase = {
      caseId: this.nextId('case'),
      objectType: 'comment',
      objectId: commentId,
      objectVersion: 1,
      surface: target.surface,
      lifecycle: 'submitted',
      visibility: 'pending_hidden',
      riskTier: target.riskProfile === 'high' ? 'high' : 'low',
      appealStatus: 'none',
      verdictSource: 'user_action',
      policyScope: `${target.surface}.default`,
      policyVersion: provenance.policyVersion,
      confidence: 1.0,
      matchedRuleIds: [],
      matchedSpans: [],
      evidenceRefs: [],
      transitionLog: [
        {
          transitionId: this.nextId('trn'),
          objectVersion: 1,
          fromLifecycle: null,
          toLifecycle: 'submitted',
          fromVisibility: null,
          toVisibility: 'pending_hidden',
          actorId: input.authorId,
          actorRole: 'author',
          verdictSource: 'user_action',
          reasonCode: 'initial_submission',
          policyVersion: provenance.policyVersion,
          evidenceRefs: [],
          occurredAt: now,
          accepted: true,
        },
      ],
      rejectedCallbacks: [],
      createdAt: now,
      updatedAt: now,
    };

    this.comments.set(commentId, comment);
    this.relations.set(commentId, relation);
    this.moderationCases.set(commentId, moderationCase);
    this.idempotencyComments.set(input.idempotencyKey, commentId);

    const outboxEvent = this.appendOutboxEvent({
      commentId,
      targetType: input.targetType,
      targetId: input.targetId,
      objectVersion: 1,
      eventType: 'comment_created',
      retractionScope: 'none',
      occurredAt: now,
      payload: {
        body: trimmedBody,
        authorId: input.authorId,
        authorName: input.authorName,
        lifecycle: 'submitted',
        visibility: 'pending_hidden',
        visitedAt: input.extension?.visitedAt,
      },
    });

    this.interactionEvents.push({
      eventId: this.nextId('ie'),
      userId: input.authorId,
      targetType: input.targetType,
      targetId: input.targetId,
      commentId,
      eventType: parentId ? 'reply' : 'impression',
      impressionId: `imp_submit_${commentId}`,
      position: 0,
      sortMode: 'evidence',
      channel: 'organic',
      objectVersion: 1,
      occurredAt: now,
    });

    return { comment, relation, moderationCase, outboxEvent, deduplicated: false };
  }

  editComment(params: {
    commentId: string;
    expectedVersion: number;
    editorId: string;
    newBody: string;
    reason?: string;
    extension?: PoiContextExtension;
    editedAt?: string;
  }): {
    comment: CommentObject;
    moderationCase: ModerationCase;
    outboxEvent: OutboxEvent;
  } {
    const comment = this.comments.get(params.commentId);
    const modCase = this.moderationCases.get(params.commentId);
    if (!comment || !modCase) {
      throw new DomainInvariantError('COMMENT_NOT_FOUND', `Comment ${params.commentId} not found.`);
    }
    if (comment.version !== params.expectedVersion) {
      throw new DomainInvariantError(
        'STALE_VERSION',
        `Expected version ${params.expectedVersion}, actual version is ${comment.version}.`,
        { expectedVersion: params.expectedVersion, actualVersion: comment.version },
      );
    }
    if (modCase.lifecycle === 'deleted_by_user') {
      throw new DomainInvariantError('ALREADY_DELETED', 'Cannot edit a comment deleted by user.');
    }

    const trimmed = params.newBody.trim();
    if (!trimmed) {
      throw new DomainInvariantError('EMPTY_BODY', 'Edited body cannot be empty.');
    }

    const now = params.editedAt ?? new Date().toISOString();
    const nextVersion = comment.version + 1;
    const normalizedBody = normalizeText(trimmed);
    const contentHash = computeContentHash(normalizedBody);

    const nextExtension = params.extension
      ? { ...comment.extension, ...params.extension }
      : comment.extension;

    const revision: CommentRevision = {
      version: nextVersion,
      body: trimmed,
      normalizedBody,
      contentHash,
      editorId: params.editorId,
      editedAt: now,
      reason: params.reason ?? 'author_correction',
      extension: nextExtension ? { ...nextExtension } : undefined,
    };

    comment.body = trimmed;
    comment.normalizedBody = normalizedBody;
    comment.contentHash = contentHash;
    comment.version = nextVersion;
    comment.extension = nextExtension;
    comment.updatedAt = now;
    comment.revisions.push(revision);

    // Editing re-enters review and triggers downstream recompute/retraction of stale claim
    const prevLifecycle = modCase.lifecycle;
    const prevVisibility = modCase.visibility;
    modCase.objectVersion = nextVersion;
    modCase.lifecycle = 'submitted';
    modCase.visibility = 'pending_hidden';
    modCase.appealStatus = 'none';
    modCase.updatedAt = now;
    modCase.transitionLog.push({
      transitionId: this.nextId('trn'),
      objectVersion: nextVersion,
      fromLifecycle: prevLifecycle,
      toLifecycle: 'submitted',
      fromVisibility: prevVisibility,
      toVisibility: 'pending_hidden',
      actorId: params.editorId,
      actorRole: 'author',
      verdictSource: 'user_action',
      reasonCode: params.reason ?? 'author_edit_resubmit',
      policyVersion: modCase.policyVersion,
      evidenceRefs: [],
      occurredAt: now,
      accepted: true,
    });

    const outboxEvent = this.appendOutboxEvent({
      commentId: comment.id,
      targetType: comment.targetType,
      targetId: comment.targetId,
      objectVersion: nextVersion,
      eventType: 'comment_edited',
      retractionScope: 'recompute_update',
      occurredAt: now,
      payload: {
        body: trimmed,
        authorId: comment.authorId,
        authorName: comment.authorName,
        lifecycle: 'submitted',
        visibility: 'pending_hidden',
        reasonCode: params.reason ?? 'author_edit_resubmit',
        visitedAt: nextExtension?.visitedAt,
      },
    });

    this.interactionEvents.push({
      eventId: this.nextId('ie'),
      userId: params.editorId,
      targetType: comment.targetType,
      targetId: comment.targetId,
      commentId: comment.id,
      eventType: 'edit',
      impressionId: `imp_edit_${comment.id}_v${nextVersion}`,
      position: 0,
      sortMode: 'evidence',
      channel: 'organic',
      objectVersion: nextVersion,
      occurredAt: now,
    });

    return { comment, moderationCase: modCase, outboxEvent };
  }

  toggleReaction(input: ToggleReactionInput): {
    reaction: UserReaction;
    delta: -1 | 0 | 1;
    deduplicated: boolean;
  } {
    const existingByIdem = this.idempotencyReactions.get(input.idempotencyKey);
    if (existingByIdem) {
      return { reaction: existingByIdem, delta: 0, deduplicated: true };
    }

    const key = reactionStorageKey(
      input.userId,
      input.targetType,
      input.targetId,
      input.reactionType,
    );
    const now = input.occurredAt ?? new Date().toISOString();
    const prev = this.userReactions.get(key);
    const wasActive = prev?.active ?? false;

    const reaction: UserReaction = {
      reactionKey: key,
      userId: input.userId,
      targetType: input.targetType,
      targetId: input.targetId,
      reactionType: input.reactionType,
      active: input.active,
      idempotencyKey: input.idempotencyKey,
      impressionId: input.impressionId,
      quarantined: input.quarantined ?? false,
      updatedAt: now,
    };

    this.userReactions.set(key, reaction);
    this.idempotencyReactions.set(input.idempotencyKey, reaction);

    let delta: -1 | 0 | 1 = 0;
    if (!wasActive && input.active) delta = 1;
    else if (wasActive && !input.active) delta = -1;

    const objVersion =
      input.targetType === 'thread' || input.targetType === 'content' || input.targetType === 'place'
        ? 1
        : (this.comments.get(input.targetId)?.version ?? 1);

    const mappedEventType: InteractionEvent['eventType'] =
      input.reactionType === 'resolved_mark'
        ? 'resolved'
        : input.reactionType;

    this.interactionEvents.push({
      eventId: this.nextId('ie'),
      userId: input.userId,
      targetType: input.targetType,
      targetId: input.targetId,
      commentId: input.targetType === 'place' || input.targetType === 'content' ? undefined : input.targetId,
      eventType: mappedEventType,
      impressionId: input.impressionId ?? `imp_direct_${input.targetId}`,
      position: input.position ?? 0,
      sortMode: input.sortMode ?? 'evidence',
      channel: input.channel ?? 'organic',
      objectVersion: objVersion,
      occurredAt: now,
    });

    if (delta !== 0) {
      this.appendOutboxEvent({
        commentId: input.targetId,
        targetType: input.targetType,
        targetId: input.targetId,
        objectVersion: objVersion,
        eventType: 'reaction_updated',
        retractionScope: 'none',
        occurredAt: now,
        payload: {
          reactionType: input.reactionType,
          delta,
        },
      });
    }

    return { reaction, delta, deduplicated: false };
  }

  mergeTarget(params: {
    sourceTargetType: TargetType;
    sourceTargetId: string;
    mergedIntoId: string;
    actorId: string;
    occurredAt?: string;
  }): OutboxEvent[] {
    const target = this.getTarget(params.sourceTargetType, params.sourceTargetId);
    if (!target) {
      throw new DomainInvariantError(
        'TARGET_NOT_FOUND',
        `Target ${params.sourceTargetType}:${params.sourceTargetId} not found.`,
      );
    }
    const now = params.occurredAt ?? new Date().toISOString();
    target.status = 'merged';
    target.mergedIntoId = params.mergedIntoId;

    const events: OutboxEvent[] = [];
    for (const comment of this.comments.values()) {
      if (
        comment.targetType === params.sourceTargetType &&
        comment.targetId === params.sourceTargetId
      ) {
        comment.version += 1;
        comment.updatedAt = now;
        const modCase = this.moderationCases.get(comment.id);
        if (modCase) {
          modCase.objectVersion = comment.version;
          modCase.updatedAt = now;
        }
        const evt = this.appendOutboxEvent({
          commentId: comment.id,
          targetType: comment.targetType,
          targetId: comment.targetId,
          objectVersion: comment.version,
          eventType: 'poi_merged',
          retractionScope: 'recompute_update',
          occurredAt: now,
          payload: {
            mergedIntoId: params.mergedIntoId,
            reasonCode: 'poi_entity_merged',
            lifecycle: modCase?.lifecycle,
            visibility: modCase?.visibility,
          },
        });
        events.push(evt);
      }
    }
    return events;
  }

  recordInteractionEvent(event: Omit<InteractionEvent, 'eventId'>): InteractionEvent {
    const full: InteractionEvent = {
      eventId: this.nextId('ie'),
      ...event,
    };
    this.interactionEvents.push(full);
    return full;
  }
}
