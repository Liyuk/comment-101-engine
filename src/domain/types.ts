export type TargetType = 'place' | 'content' | 'product' | 'question' | 'thread';

export type SurfaceType = 'content_zone' | 'comment_zone';

export type SortMode = 'evidence' | 'top' | 'newest' | 'resolved';

export type AuthorshipMode =
  | 'human'
  | 'ai_assisted'
  | 'ai_generated'
  | 'system_seed'
  | 'unknown';

export type ExperienceEvidence =
  | 'verified_visit'
  | 'verified_order'
  | 'self_reported'
  | 'none';

export type TrainingEligibility =
  | 'allowed'
  | 'opted_out'
  | 'retracted'
  | 'prohibited';

export interface ProvenanceMetadata {
  authorshipMode: AuthorshipMode;
  experienceEvidence: ExperienceEvidence;
  provenanceSource: string;
  labelConfidence: number;
  policyVersion: string;
  trainingEligibility: TrainingEligibility;
}

export interface PoiContextExtension {
  visitedAt?: string;
  waitMinutes?: number;
  strollerFriendly?: boolean;
  kidFriendly?: boolean;
  partyType?: 'family_kids' | 'solo' | 'group' | 'merchant_official' | 'unknown';
  sku?: string;
  orderProvenance?: string;
}

export interface TargetEntity {
  targetType: TargetType;
  targetId: string;
  surface: SurfaceType;
  title: string;
  category: string;
  status: 'active' | 'merged' | 'takedown';
  mergedIntoId?: string;
  maxReplyDepth: 0 | 1 | 3;
  riskProfile: 'low' | 'standard' | 'high';
  metadata: Record<string, string | number | boolean>;
}

export interface CommentRevision {
  version: number;
  body: string;
  normalizedBody: string;
  contentHash: string;
  editorId: string;
  editedAt: string;
  reason: string;
  extension?: PoiContextExtension;
}

/**
 * Authoritative CommentObject: holds body, provenance, and immutable revision
 * history. Strictly excludes mutable counters and moderation verdicts.
 */
export interface CommentObject {
  id: string;
  targetType: TargetType;
  targetId: string;
  authorId: string;
  authorName: string;
  authorTier: 'newcomer' | 'regular' | 'trusted_local' | 'merchant' | 'official';
  surface: SurfaceType;
  body: string;
  normalizedBody: string;
  contentHash: string;
  locale: 'zh-CN' | 'en' | 'bilingual';
  version: number;
  revisions: CommentRevision[];
  provenance: ProvenanceMetadata;
  extension?: PoiContextExtension;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Separated structural relation connecting a comment to its domain target,
 * root thread, parent comment, and independent replyToUserId.
 */
export interface CommentRelation {
  commentId: string;
  targetType: TargetType;
  targetId: string;
  rootId: string;
  parentId: string | null;
  replyToCommentId: string | null;
  replyToUserId: string | null;
  depth: number;
  pinned: boolean;
  pinExpiresAt?: string;
}

export const MODERATION_LIFECYCLES = [
  'submitted',
  'pre_screened',
  'pending_manual',
  'public',
  'folded',
  'author_only_shadow',
  'hidden',
  'deleted_by_user',
  'removed_by_policy',
  'appealed',
  'reinstated',
  'upheld',
] as const;

export type ModerationLifecycle = (typeof MODERATION_LIFECYCLES)[number];

export type VisibilityState =
  | 'public_visible'
  | 'folded_low_weight'
  | 'author_only_shadow'
  | 'pending_hidden'
  | 'merchant_disputed_visible'
  | 'privacy_masked'
  | 'retracted_invisible';

export type RiskTier = 'low' | 'medium' | 'high' | 'critical';

export type AppealStatus = 'none' | 'open' | 'reinstated' | 'upheld';

export type VerdictSource =
  | 'auto_screen'
  | 'human_first_review'
  | 'human_secondary_review'
  | 'ai_quality_audit'
  | 'user_action'
  | 'system_policy';

export type ActorRole =
  | 'system'
  | 'classifier'
  | 'reviewer_l1'
  | 'reviewer_l2'
  | 'quality_auditor'
  | 'author'
  | 'merchant';

export interface TransitionAuditEntry {
  transitionId: string;
  objectVersion: number;
  fromLifecycle: ModerationLifecycle | null;
  toLifecycle: ModerationLifecycle;
  fromVisibility: VisibilityState | null;
  toVisibility: VisibilityState;
  actorId: string;
  actorRole: ActorRole;
  verdictSource: VerdictSource;
  reasonCode: string;
  policyVersion: string;
  modelVersion?: string;
  evidenceRefs: string[];
  occurredAt: string;
  accepted: boolean;
  rejectionReason?: string;
}

export interface MerchantDispute {
  disputeId: string;
  merchantId: string;
  reason: string;
  evidenceUrls: string[];
  filedAt: string;
  status: 'open' | 'dismissed' | 'upheld';
}

export interface QualityAuditRecord {
  auditedAt: string;
  stratum: ModerationLifecycle;
  auditorId: string;
  falsePositive: boolean;
  falseNegative: boolean;
  notes: string;
}

export interface ModerationCase {
  caseId: string;
  objectType: 'comment';
  objectId: string;
  objectVersion: number;
  surface: SurfaceType;
  lifecycle: ModerationLifecycle;
  visibility: VisibilityState;
  riskTier: RiskTier;
  appealStatus: AppealStatus;
  verdictSource: VerdictSource;
  policyScope: string;
  policyVersion: string;
  modelVersion?: string;
  confidence: number;
  matchedRuleIds: string[];
  matchedSpans: string[];
  evidenceRefs: string[];
  merchantDispute?: MerchantDispute;
  aiQualityAudit?: QualityAuditRecord;
  transitionLog: TransitionAuditEntry[];
  rejectedCallbacks: TransitionAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type ReactionType = 'helpful' | 'like' | 'save' | 'resolved_mark' | 'report';

export interface UserReaction {
  reactionKey: string;
  userId: string;
  targetType: TargetType;
  targetId: string;
  reactionType: ReactionType;
  active: boolean;
  idempotencyKey: string;
  impressionId?: string;
  quarantined: boolean;
  updatedAt: string;
}

export type InteractionEventType =
  | 'impression'
  | 'expand'
  | 'helpful'
  | 'like'
  | 'save'
  | 'reply'
  | 'resolved'
  | 'report'
  | 'edit'
  | 'hide'
  | 'delete';

export interface InteractionEvent {
  eventId: string;
  userId: string;
  targetType: TargetType;
  targetId: string;
  commentId?: string;
  eventType: InteractionEventType;
  impressionId: string;
  position: number;
  sortMode: SortMode;
  channel: 'organic' | 'paid' | 'promoted';
  objectVersion: number;
  occurredAt: string;
  context?: Record<string, string | number | boolean>;
}

export interface ReactionCounterShard {
  targetType: TargetType;
  targetId: string;
  reactionType: ReactionType;
  shardId: number;
  delta: number;
  updatedAt: string;
}

/** Rebuildable downstream counter projection, never authoritative for visibility. */
export interface CommentCounters {
  targetType: TargetType;
  targetId: string;
  helpfulCount: number;
  likeCount: number;
  saveCount: number;
  replyCount: number;
  reportCount: number;
  resolvedCount: number;
  quarantinedCount: number;
  version: number;
  lastCompactedAt: string;
}

export type OutboxEventType =
  | 'comment_created'
  | 'comment_edited'
  | 'comment_published'
  | 'comment_folded'
  | 'comment_retracted'
  | 'comment_deleted'
  | 'comment_reinstated'
  | 'poi_merged'
  | 'reaction_updated';

export type RetractionScope = 'none' | 'recompute_update' | 'full_retract';

export type ProjectionName =
  | 'read_cache'
  | 'sharded_counters'
  | 'notification_previews'
  | 'search_vector_index'
  | 'ai_summary_citations';

export interface OutboxEvent {
  eventId: string;
  seq: number;
  commentId: string;
  targetType: TargetType;
  targetId: string;
  objectVersion: number;
  eventType: OutboxEventType;
  retractionScope: RetractionScope;
  occurredAt: string;
  payload: {
    body?: string;
    authorId?: string;
    authorName?: string;
    lifecycle?: ModerationLifecycle;
    visibility?: VisibilityState;
    reasonCode?: string;
    mergedIntoId?: string;
    visitedAt?: string;
    reactionType?: ReactionType;
    delta?: number;
  };
}

export function normalizeText(text: string): string {
  // Normalize NFKC (collapses full-width ASCII / compatibility variants) and zero-width chars
  return text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeContentHash(input: string): string {
  // Deterministic 64-bit FNV-1a dual-lane digest (browser + Node identical, zero crypto dependency)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv64:${p1}${p2}`;
}

export function isPubliclySearchable(c: Pick<ModerationCase, 'lifecycle' | 'visibility'>): boolean {
  if (
    c.visibility === 'public_visible' ||
    c.visibility === 'merchant_disputed_visible'
  ) {
    return (
      c.lifecycle === 'public' ||
      c.lifecycle === 'reinstated'
    );
  }
  return false;
}

export function isVisibleInThreadList(c: Pick<ModerationCase, 'lifecycle' | 'visibility'>, viewerId?: string, authorId?: string): boolean {
  if (c.visibility === 'retracted_invisible' || c.visibility === 'pending_hidden') {
    return false;
  }
  if (c.visibility === 'author_only_shadow') {
    return Boolean(viewerId && authorId && viewerId === authorId);
  }
  return (
    c.visibility === 'public_visible' ||
    c.visibility === 'folded_low_weight' ||
    c.visibility === 'merchant_disputed_visible' ||
    c.visibility === 'privacy_masked'
  );
}
