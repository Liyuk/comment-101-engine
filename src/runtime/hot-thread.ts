import { DomainStore } from '../domain/store.ts';
import {
  isVisibleInThreadList,
  type CommentCounters,
  type CommentObject,
  type CommentRelation,
  type ModerationCase,
  type ReactionCounterShard,
  type ReactionType,
  type SortMode,
  type TargetType,
  type UserReaction,
} from '../domain/types.ts';
import {
  RuleBasedClassifier,
  type ClassifierInput,
  type ClassifierVerdict,
  type ModerationClassifier,
} from '../governance/risk.ts';

export function computeWilsonLowerBound(positive: number, total: number, z = 1.96): number {
  if (total <= 0 || positive <= 0) return 0;
  const clampedPos = Math.min(positive, total);
  const p = clampedPos / total;
  const z2 = z * z;
  const numerator =
    p + z2 / (2 * total) - z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  const denominator = 1 + z2 / total;
  return Math.max(0, Math.min(1, numerator / denominator));
}

export function shardForWrite(userId: string, commentId: string, shardCount = 8): number {
  let h = 2166136261;
  const key = `${userId}:${commentId}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % shardCount;
}

export class ShardedCounterStore {
  readonly shardCount: number;
  private readonly shards = new Map<string, ReactionCounterShard>();
  private readonly replyCounts = new Map<string, number>();
  private readonly snapshots = new Map<string, CommentCounters>();
  private readonly shardWritesByIndex: number[];

  constructor(shardCount = 8) {
    this.shardCount = shardCount;
    this.shardWritesByIndex = new Array(shardCount).fill(0);
  }

  private shardMapKey(
    targetType: TargetType,
    targetId: string,
    reactionType: ReactionType,
    shardId: number,
  ): string {
    return `${targetType}:${targetId}:${reactionType}:${shardId}`;
  }

  private snapshotKey(targetType: TargetType, targetId: string): string {
    return `${targetType}:${targetId}`;
  }

  applyReactionDelta(params: {
    targetType: TargetType;
    targetId: string;
    reactionType: ReactionType;
    userId: string;
    delta: number;
    quarantined?: boolean;
    nowIso?: string;
  }): number {
    if (params.delta === 0) return 0;
    const shardId = shardForWrite(params.userId, params.targetId, this.shardCount);
    const key = this.shardMapKey(
      params.targetType,
      params.targetId,
      params.reactionType,
      shardId,
    );
    const now = params.nowIso ?? new Date().toISOString();
    const existing = this.shards.get(key);
    const effectiveDelta = params.quarantined ? 0 : params.delta;

    if (existing) {
      existing.delta += effectiveDelta;
      existing.updatedAt = now;
    } else {
      this.shards.set(key, {
        targetType: params.targetType,
        targetId: params.targetId,
        reactionType: params.reactionType,
        shardId,
        delta: effectiveDelta,
        updatedAt: now,
      });
    }
    this.shardWritesByIndex[shardId] = (this.shardWritesByIndex[shardId] ?? 0) + 1;

    // Also update snapshot incrementally if quarantined count needs tracking
    const snap = this.getOrCreateSnapshot(params.targetType, params.targetId, now);
    if (params.quarantined && params.delta > 0) {
      snap.quarantinedCount += params.delta;
    }
    return shardId;
  }

  incrementReplyCount(targetType: TargetType, targetId: string, delta: number): void {
    const k = this.snapshotKey(targetType, targetId);
    this.replyCounts.set(k, Math.max(0, (this.replyCounts.get(k) ?? 0) + delta));
  }

  compactTarget(targetType: TargetType, targetId: string, version = 1, nowIso?: string): CommentCounters {
    const now = nowIso ?? new Date().toISOString();
    const sums: Record<ReactionType, number> = {
      helpful: 0,
      like: 0,
      save: 0,
      resolved_mark: 0,
      report: 0,
    };

    for (const shard of this.shards.values()) {
      if (shard.targetType === targetType && shard.targetId === targetId) {
        sums[shard.reactionType] += shard.delta;
      }
    }

    const prev = this.snapshots.get(this.snapshotKey(targetType, targetId));
    const replyCount = this.replyCounts.get(this.snapshotKey(targetType, targetId)) ?? 0;

    const counters: CommentCounters = {
      targetType,
      targetId,
      helpfulCount: Math.max(0, sums.helpful),
      likeCount: Math.max(0, sums.like),
      saveCount: Math.max(0, sums.save),
      replyCount: Math.max(0, replyCount),
      reportCount: Math.max(0, sums.report),
      resolvedCount: Math.max(0, sums.resolved_mark),
      quarantinedCount: prev?.quarantinedCount ?? 0,
      version,
      lastCompactedAt: now,
    };
    this.snapshots.set(this.snapshotKey(targetType, targetId), counters);
    return counters;
  }

  getCounters(targetType: TargetType, targetId: string): CommentCounters {
    return this.compactTarget(targetType, targetId);
  }

  getShardWriteDistribution(): number[] {
    return [...this.shardWritesByIndex];
  }

  /**
   * Rebuilds all counters cleanly from authoritative UserReaction + CommentRelation tables.
   */
  rebuildFromAuthoritative(
    reactions: Iterable<UserReaction>,
    relations: Iterable<CommentRelation>,
    moderationCases: Map<string, ModerationCase>,
    nowIso?: string,
  ): void {
    this.shards.clear();
    this.replyCounts.clear();
    this.snapshots.clear();
    this.shardWritesByIndex.fill(0);

    const now = nowIso ?? new Date().toISOString();

    for (const rel of relations) {
      if (rel.parentId) {
        const mc = moderationCases.get(rel.commentId);
        if (mc && (mc.lifecycle === 'public' || mc.lifecycle === 'reinstated')) {
          this.incrementReplyCount('thread', rel.rootId, 1);
        }
      }
    }

    for (const r of reactions) {
      if (!r.active) continue;
      this.applyReactionDelta({
        targetType: r.targetType,
        targetId: r.targetId,
        reactionType: r.reactionType,
        userId: r.userId,
        delta: 1,
        quarantined: r.quarantined,
        nowIso: now,
      });
    }
  }

  private getOrCreateSnapshot(
    targetType: TargetType,
    targetId: string,
    now: string,
  ): CommentCounters {
    const k = this.snapshotKey(targetType, targetId);
    let snap = this.snapshots.get(k);
    if (!snap) {
      snap = {
        targetType,
        targetId,
        helpfulCount: 0,
        likeCount: 0,
        saveCount: 0,
        replyCount: 0,
        reportCount: 0,
        resolvedCount: 0,
        quarantinedCount: 0,
        version: 1,
        lastCompactedAt: now,
      };
      this.snapshots.set(k, snap);
    }
    return snap;
  }
}

export interface RankedCommentItem {
  comment: CommentObject;
  relation: CommentRelation;
  moderationCase: ModerationCase;
  counters: CommentCounters;
  replies: RankedCommentItem[];
  sortScore: number;
  scoreBreakdown: {
    wilson: number;
    timeDecay: number;
    evidenceBoost: number;
    pinnedBonus: number;
  };
}

export interface ThreadPageResult {
  cacheKey: string;
  contentVersion: number;
  items: RankedCommentItem[];
  nextCursor: string | null;
  totalTopLevelCount: number;
  cacheHit: boolean;
  coalesced: boolean;
  queryLatencyMs: number;
}

export interface CompositeCursor {
  score: number;
  commentId: string;
}

export function encodeCursor(cursor: CompositeCursor): string {
  return `${cursor.score.toFixed(6)}|${cursor.commentId}`;
}

export function decodeCursor(raw?: string | null): CompositeCursor | null {
  if (!raw) return null;
  const idx = raw.indexOf('|');
  if (idx <= 0) return null;
  const score = Number(raw.slice(0, idx));
  const commentId = raw.slice(idx + 1);
  if (!Number.isFinite(score) || !commentId) return null;
  return { score, commentId };
}

export function computeCommentSortScore(params: {
  comment: CommentObject;
  relation: CommentRelation;
  modCase: ModerationCase;
  counters: CommentCounters;
  sortMode: SortMode;
  nowMs: number;
}): RankedCommentItem['scoreBreakdown'] & { total: number } {
  const { comment, relation, modCase, counters, sortMode, nowMs } = params;

  const positive = counters.helpfulCount + counters.saveCount * 1.2 + counters.resolvedCount * 1.5;
  const totalObservations = Math.max(positive + counters.reportCount * 2 + 2, 3);
  const wilson = computeWilsonLowerBound(positive, totalObservations);

  const createdMs = Date.parse(comment.createdAt);
  const ageHours = Math.max(0, (nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs)) / 3_600_000);
  // Half-life ~ 720h (30 days) for POI/community evidence
  const timeDecay = Math.exp(-ageHours / 720);

  let evidenceBoost = 0;
  if (comment.provenance.experienceEvidence === 'verified_visit') evidenceBoost += 0.4;
  else if (comment.provenance.experienceEvidence === 'verified_order') evidenceBoost += 0.4;
  else if (comment.provenance.experienceEvidence === 'self_reported') evidenceBoost += 0.15;

  if (comment.extension?.waitMinutes !== undefined) evidenceBoost += 0.2;
  if (comment.extension?.strollerFriendly !== undefined) evidenceBoost += 0.15;
  if (comment.extension?.kidFriendly !== undefined) evidenceBoost += 0.1;
  if (comment.body.length >= 30) evidenceBoost += 0.15;
  evidenceBoost = Math.min(1, evidenceBoost);

  const pinnedBonus = relation.pinned ? 1.5 : 0;
  const foldedPenalty = modCase.lifecycle === 'folded' ? 1.2 : 0;

  let total = 0;
  if (sortMode === 'evidence') {
    total = 0.42 * wilson + 0.28 * timeDecay + 0.30 * evidenceBoost + pinnedBonus - foldedPenalty;
  } else if (sortMode === 'top') {
    total = 0.60 * wilson + 0.20 * evidenceBoost + 0.20 * timeDecay + pinnedBonus - foldedPenalty;
  } else if (sortMode === 'resolved') {
    const resolvedBonus = counters.resolvedCount > 0 ? 0.5 : 0;
    total = resolvedBonus + 0.35 * wilson + 0.35 * evidenceBoost + 0.30 * timeDecay + pinnedBonus - foldedPenalty;
  } else {
    // newest
    total = (Number.isFinite(createdMs) ? createdMs / 1e13 : 0) + pinnedBonus - foldedPenalty;
  }

  return {
    wilson: Number(wilson.toFixed(4)),
    timeDecay: Number(timeDecay.toFixed(4)),
    evidenceBoost: Number(evidenceBoost.toFixed(4)),
    pinnedBonus,
    total: Number(total.toFixed(6)),
  };
}

export function buildThreadCacheKey(params: {
  targetType: TargetType;
  targetId: string;
  sortMode: SortMode;
  contentVersion: number;
  cursor?: string | null;
  viewerScope?: string;
}): string {
  return [
    params.targetType,
    params.targetId,
    params.sortMode,
    `v${params.contentVersion}`,
    params.cursor ?? 'root',
    params.viewerScope ?? 'anon',
  ].join(':');
}

export interface CoalescerStats {
  totalRequests: number;
  cacheHits: number;
  backendQueriesExecuted: number;
  coalescedRequests: number;
  cacheInvalidations: number;
}

export class HotThreadReadService {
  private readonly store: DomainStore;
  private readonly counters: ShardedCounterStore;
  private readonly inFlight = new Map<string, Promise<Omit<ThreadPageResult, 'cacheHit' | 'coalesced' | 'queryLatencyMs'>>>();
  private readonly cache = new Map<string, Omit<ThreadPageResult, 'cacheHit' | 'coalesced' | 'queryLatencyMs'>>();
  private readonly targetVersions = new Map<string, number>();

  readonly stats: CoalescerStats = {
    totalRequests: 0,
    cacheHits: 0,
    backendQueriesExecuted: 0,
    coalescedRequests: 0,
    cacheInvalidations: 0,
  };

  constructor(store: DomainStore, counters: ShardedCounterStore) {
    this.store = store;
    this.counters = counters;
  }

  getTargetContentVersion(targetType: TargetType, targetId: string): number {
    return this.targetVersions.get(`${targetType}:${targetId}`) ?? 1;
  }

  invalidateTarget(targetType: TargetType, targetId: string): number {
    const key = `${targetType}:${targetId}`;
    const next = (this.targetVersions.get(key) ?? 1) + 1;
    this.targetVersions.set(key, next);
    const prefix = `${targetType}:${targetId}:`;
    for (const cacheKey of this.cache.keys()) {
      if (cacheKey.startsWith(prefix)) {
        this.cache.delete(cacheKey);
      }
    }
    this.stats.cacheInvalidations += 1;
    return next;
  }

  resetStats(): void {
    this.stats.totalRequests = 0;
    this.stats.cacheHits = 0;
    this.stats.backendQueriesExecuted = 0;
    this.stats.coalescedRequests = 0;
    this.stats.cacheInvalidations = 0;
  }

  clearCacheOnly(): void {
    this.cache.clear();
  }

  async readThreadPage(params: {
    targetType: TargetType;
    targetId: string;
    sortMode?: SortMode;
    cursor?: string | null;
    limit?: number;
    viewerId?: string;
    nowIso?: string;
    simulatedDbDelayMs?: number;
  }): Promise<ThreadPageResult> {
    const start = performance.now();
    this.stats.totalRequests += 1;

    const sortMode = params.sortMode ?? 'evidence';
    const contentVersion = this.getTargetContentVersion(params.targetType, params.targetId);
    const viewerScope = params.viewerId ? `u:${params.viewerId}` : 'anon';
    const cacheKey = buildThreadCacheKey({
      targetType: params.targetType,
      targetId: params.targetId,
      sortMode,
      contentVersion,
      cursor: params.cursor,
      viewerScope,
    });

    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.stats.cacheHits += 1;
      return {
        ...cached,
        cacheHit: true,
        coalesced: false,
        queryLatencyMs: Number((performance.now() - start).toFixed(3)),
      };
    }

    const existingPromise = this.inFlight.get(cacheKey);
    if (existingPromise) {
      this.stats.coalescedRequests += 1;
      const result = await existingPromise;
      return {
        ...result,
        cacheHit: false,
        coalesced: true,
        queryLatencyMs: Number((performance.now() - start).toFixed(3)),
      };
    }

    const computePromise = (async () => {
      this.stats.backendQueriesExecuted += 1;
      if (params.simulatedDbDelayMs && params.simulatedDbDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, params.simulatedDbDelayMs));
      }
      return this.executeBackendThreadQuery({
        cacheKey,
        contentVersion,
        targetType: params.targetType,
        targetId: params.targetId,
        sortMode,
        cursor: params.cursor,
        limit: params.limit ?? 10,
        viewerId: params.viewerId,
        nowIso: params.nowIso,
      });
    })();

    this.inFlight.set(cacheKey, computePromise);
    try {
      const result = await computePromise;
      this.cache.set(cacheKey, result);
      return {
        ...result,
        cacheHit: false,
        coalesced: false,
        queryLatencyMs: Number((performance.now() - start).toFixed(3)),
      };
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  private executeBackendThreadQuery(params: {
    cacheKey: string;
    contentVersion: number;
    targetType: TargetType;
    targetId: string;
    sortMode: SortMode;
    cursor?: string | null;
    limit: number;
    viewerId?: string;
    nowIso?: string;
  }): Omit<ThreadPageResult, 'cacheHit' | 'coalesced' | 'queryLatencyMs'> {
    const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
    const topLevel: RankedCommentItem[] = [];
    const repliesByRoot = new Map<string, RankedCommentItem[]>();

    for (const comment of this.store.comments.values()) {
      if (comment.targetType !== params.targetType || comment.targetId !== params.targetId) {
        continue;
      }
      const relation = this.store.relations.get(comment.id);
      const modCase = this.store.moderationCases.get(comment.id);
      if (!relation || !modCase) continue;
      if (!isVisibleInThreadList(modCase, params.viewerId, comment.authorId)) {
        continue;
      }

      const counters = this.counters.getCounters('thread', comment.id);
      const breakdown = computeCommentSortScore({
        comment,
        relation,
        modCase,
        counters,
        sortMode: params.sortMode,
        nowMs,
      });

      const item: RankedCommentItem = {
        comment,
        relation,
        moderationCase: modCase,
        counters,
        replies: [],
        sortScore: breakdown.total,
        scoreBreakdown: {
          wilson: breakdown.wilson,
          timeDecay: breakdown.timeDecay,
          evidenceBoost: breakdown.evidenceBoost,
          pinnedBonus: breakdown.pinnedBonus,
        },
      };

      if (relation.depth === 0) {
        topLevel.push(item);
      } else {
        const list = repliesByRoot.get(relation.rootId) ?? [];
        list.push(item);
        repliesByRoot.set(relation.rootId, list);
      }
    }

    for (const rootItem of topLevel) {
      const replies = repliesByRoot.get(rootItem.comment.id) ?? [];
      replies.sort((a, b) => Date.parse(a.comment.createdAt) - Date.parse(b.comment.createdAt));
      rootItem.replies = replies;
    }

    // Deterministic composite sort key: (sortScore DESC, commentId ASC)
    topLevel.sort((a, b) => {
      if (b.sortScore !== a.sortScore) return b.sortScore - a.sortScore;
      return a.comment.id.localeCompare(b.comment.id);
    });

    const parsedCursor = decodeCursor(params.cursor);
    const filtered = parsedCursor
      ? topLevel.filter(
          (item) =>
            item.sortScore < parsedCursor.score ||
            (item.sortScore === parsedCursor.score &&
              item.comment.id.localeCompare(parsedCursor.commentId) > 0),
        )
      : topLevel;

    const slice = filtered.slice(0, params.limit);
    const hasMore = filtered.length > params.limit;
    const lastItem = slice[slice.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? encodeCursor({ score: lastItem.sortScore, commentId: lastItem.comment.id })
        : null;

    return {
      cacheKey: params.cacheKey,
      contentVersion: params.contentVersion,
      items: slice,
      nextCursor,
      totalTopLevelCount: topLevel.length,
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Risk-Tiered Degradation Circuit Breaker                                    */
/* -------------------------------------------------------------------------- */

export type BreakerState = 'closed' | 'open' | 'half_open';

export interface ScreenedDecision {
  verdict: ClassifierVerdict;
  circuitState: BreakerState;
  degradationPolicyApplied:
    | 'normal'
    | 'degraded_fail_closed_high_risk'
    | 'degraded_low_risk_async_audit';
  needsAsyncAudit: boolean;
}

export class ModerationCircuitBreaker {
  state: BreakerState = 'closed';
  consecutiveFailures = 0;
  tripsCount = 0;
  degradedLowRiskBypassCount = 0;
  degradedHighRiskHoldCount = 0;

  readonly failureThreshold: number;
  readonly latencyBudgetMs: number;
  private readonly ruleFallback: RuleBasedClassifier;

  constructor(options?: {
    failureThreshold?: number;
    latencyBudgetMs?: number;
    ruleFallback?: RuleBasedClassifier;
  }) {
    this.failureThreshold = options?.failureThreshold ?? 2;
    this.latencyBudgetMs = options?.latencyBudgetMs ?? 150;
    this.ruleFallback = options?.ruleFallback ?? new RuleBasedClassifier();
  }

  tripOpen(): void {
    if (this.state !== 'open') {
      this.state = 'open';
      this.tripsCount += 1;
    }
  }

  reset(): void {
    this.state = 'closed';
    this.consecutiveFailures = 0;
  }

  async screen(
    classifier: ModerationClassifier,
    input: ClassifierInput,
  ): Promise<ScreenedDecision> {
    if (this.state === 'open') {
      return this.applyRiskTieredDegradation(input, 'circuit_open_bypass');
    }

    try {
      const verdict = await classifier.classify(input);
      if (verdict.latencyMs > this.latencyBudgetMs) {
        if (this.recordFailure()) {
          return this.applyRiskTieredDegradation(input, 'latency_budget_exceeded');
        }
      } else {
        this.consecutiveFailures = 0;
        if (this.state === 'half_open') this.state = 'closed';
      }
      return {
        verdict,
        circuitState: this.state,
        degradationPolicyApplied: 'normal',
        needsAsyncAudit: false,
      };
    } catch {
      this.recordFailure();
      return this.applyRiskTieredDegradation(input, 'classifier_exception');
    }
  }

  private recordFailure(): boolean {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.tripOpen();
      return true;
    }
    return false;
  }

  private async applyRiskTieredDegradation(
    input: ClassifierInput,
    _reason: string,
  ): Promise<ScreenedDecision> {
    const ruleVerdict = await this.ruleFallback.classify(input);

    // High-risk gate: lexical hits, links, newcomers without verified visit/order
    const hasLinkOrContact = /(?:https?:\/\/|微信|wechat|wx|vx|telegram|tg)/iu.test(input.body);
    const isHighRiskContext =
      ruleVerdict.recommendedRiskTier === 'high' ||
      ruleVerdict.recommendedRiskTier === 'critical' ||
      hasLinkOrContact ||
      (input.authorTier === 'newcomer' && !input.hasVerifiedVisitOrOrder);

    if (isHighRiskContext && input.surface === 'comment_zone') {
      this.degradedHighRiskHoldCount += 1;
      const heldVerdict: ClassifierVerdict = {
        ...ruleVerdict,
        degraded: true,
        recommendedRiskTier:
          ruleVerdict.recommendedRiskTier === 'critical' ? 'critical' : 'high',
        recommendedLifecycle:
          ruleVerdict.recommendedLifecycle === 'removed_by_policy'
            ? 'removed_by_policy'
            : 'pending_manual',
        recommendedVisibility:
          ruleVerdict.recommendedLifecycle === 'removed_by_policy'
            ? 'retracted_invisible'
            : 'pending_hidden',
      };
      return {
        verdict: heldVerdict,
        circuitState: this.state,
        degradationPolicyApplied: 'degraded_fail_closed_high_risk',
        needsAsyncAudit: true,
      };
    }

    // Low-risk surface / verified patron / editorial content zone: stay available + async audit
    this.degradedLowRiskBypassCount += 1;
    return {
      verdict: {
        ...ruleVerdict,
        degraded: true,
      },
      circuitState: this.state,
      degradationPolicyApplied: 'degraded_low_risk_async_audit',
      needsAsyncAudit: true,
    };
  }
}
