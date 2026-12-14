import { DomainStore } from '../domain/store.ts';
import {
  isPubliclySearchable,
  normalizeText,
  type OutboxEvent,
  type ProjectionName,
  type TargetType,
} from '../domain/types.ts';
import { HotThreadReadService, ShardedCounterStore } from '../runtime/hot-thread.ts';

export interface Watermark {
  version: number;
  seq: number;
}

export interface ProjectionDeliveryMetric {
  eventId: string;
  commentId: string;
  objectVersion: number;
  projection: ProjectionName;
  latencyMs: number;
  droppedAsStale: boolean;
}

export interface NotificationPreview {
  notificationId: string;
  commentId: string;
  targetType: TargetType;
  targetId: string;
  objectVersion: number;
  authorName: string;
  previewText: string;
  status: 'active' | 'updated' | 'retracted';
  updatedAt: string;
}

export interface SearchIndexedDoc {
  commentId: string;
  targetType: TargetType;
  targetId: string;
  objectVersion: number;
  body: string;
  tokens: Set<string>;
  visitedAt?: string;
  waitMinutes?: number;
  strollerFriendly?: boolean;
  kidFriendly?: boolean;
}

export interface AICitationItem {
  commentId: string;
  objectVersion: number;
  authorName: string;
  snippet: string;
  visitedAt?: string;
  experienceEvidence: string;
}

export interface AISummaryRecord {
  targetType: TargetType;
  targetId: string;
  summaryText: string;
  citations: AICitationItem[];
  status: 'fresh' | 'recomputed' | 'quarantined';
  recomputeCount: number;
  lastRecomputedAt: string;
}

export function tokenizeBilingualSearch(text: string): Set<string> {
  const clean = normalizeText(text).toLowerCase();
  const tokens = new Set<string>();
  // Latin words / numbers
  const asciiWords = clean.match(/[a-z0-9_]+/g) ?? [];
  for (const w of asciiWords) {
    if (w.length >= 2) tokens.add(w);
  }
  // CJK unigrams & overlapping bigrams
  const hanRuns = clean.match(/[\p{Script=Han}]+/gu) ?? [];
  for (const run of hanRuns) {
    for (let i = 0; i < run.length; i++) {
      tokens.add(run[i]!);
      if (i + 1 < run.length) {
        tokens.add(run.slice(i, i + 2));
      }
    }
  }
  return tokens;
}

export class BaseProjection {
  readonly name: ProjectionName;
  paused = false;
  readonly pendingQueue: OutboxEvent[] = [];
  readonly watermarks = new Map<string, Watermark>();
  processedCount = 0;
  droppedStaleCount = 0;

  constructor(name: ProjectionName) {
    this.name = name;
  }

  protected shouldAccept(event: OutboxEvent): boolean {
    if (event.eventType === 'reaction_updated') {
      return true;
    }
    const prev = this.watermarks.get(event.commentId);
    if (!prev) {
      this.watermarks.set(event.commentId, { version: event.objectVersion, seq: event.seq });
      return true;
    }
    if (event.objectVersion < prev.version) {
      this.droppedStaleCount += 1;
      return false;
    }
    if (event.objectVersion === prev.version && event.seq <= prev.seq) {
      this.droppedStaleCount += 1;
      return false;
    }
    this.watermarks.set(event.commentId, { version: event.objectVersion, seq: event.seq });
    return true;
  }
}

export class ReadCacheProjection extends BaseProjection {
  private readonly readService: HotThreadReadService;
  readonly activeVisibleComments = new Map<string, { targetId: string; version: number; body: string }>();

  constructor(readService: HotThreadReadService) {
    super('read_cache');
    this.readService = readService;
  }

  apply(event: OutboxEvent, store: DomainStore): boolean {
    if (!this.shouldAccept(event)) return false;
    if (event.eventType === 'reaction_updated') {
      this.processedCount += 1;
      return true;
    }

    const comment = store.comments.get(event.commentId);
    const modCase = store.moderationCases.get(event.commentId);

    if (
      event.retractionScope === 'full_retract' ||
      event.eventType === 'comment_deleted' ||
      event.eventType === 'comment_retracted' ||
      event.eventType === 'comment_edited' ||
      !comment ||
      !modCase ||
      !isPubliclySearchable(modCase)
    ) {
      this.activeVisibleComments.delete(event.commentId);
    } else {
      this.activeVisibleComments.set(event.commentId, {
        targetId: comment.targetId,
        version: comment.version,
        body: comment.body,
      });
    }

    this.readService.invalidateTarget(event.targetType, event.targetId);
    this.processedCount += 1;
    return true;
  }
}

export class CounterProjection extends BaseProjection {
  private readonly counters: ShardedCounterStore;
  private readonly countedReplies = new Set<string>();

  constructor(counters: ShardedCounterStore) {
    super('sharded_counters');
    this.counters = counters;
  }

  apply(event: OutboxEvent, store: DomainStore): boolean {
    if (!this.shouldAccept(event)) return false;

    if (event.eventType === 'reaction_updated') {
      this.counters.compactTarget(event.targetType, event.targetId, event.objectVersion, event.occurredAt);
      this.processedCount += 1;
      return true;
    }

    const rel = store.relations.get(event.commentId);
    const modCase = store.moderationCases.get(event.commentId);
    if (rel && rel.parentId) {
      const shouldBeCounted =
        Boolean(modCase) &&
        (modCase!.lifecycle === 'public' || modCase!.lifecycle === 'reinstated');
      const currentlyCounted = this.countedReplies.has(event.commentId);

      if (shouldBeCounted && !currentlyCounted) {
        this.countedReplies.add(event.commentId);
        this.counters.incrementReplyCount('thread', rel.rootId, 1);
        this.counters.compactTarget('thread', rel.rootId, event.objectVersion, event.occurredAt);
      } else if (!shouldBeCounted && currentlyCounted) {
        this.countedReplies.delete(event.commentId);
        this.counters.incrementReplyCount('thread', rel.rootId, -1);
        this.counters.compactTarget('thread', rel.rootId, event.objectVersion, event.occurredAt);
      }
    }

    this.processedCount += 1;
    return true;
  }
}

export class NotificationPreviewProjection extends BaseProjection {
  readonly previews = new Map<string, NotificationPreview>();

  constructor() {
    super('notification_previews');
  }

  apply(event: OutboxEvent, store: DomainStore): boolean {
    if (!this.shouldAccept(event)) return false;
    if (event.eventType === 'reaction_updated') {
      this.processedCount += 1;
      return true;
    }

    const comment = store.comments.get(event.commentId);
    const modCase = store.moderationCases.get(event.commentId);
    const existing = this.previews.get(event.commentId);

    if (
      event.retractionScope === 'full_retract' ||
      event.eventType === 'comment_deleted' ||
      event.eventType === 'comment_retracted' ||
      !comment ||
      !modCase ||
      modCase.visibility === 'retracted_invisible' ||
      modCase.visibility === 'author_only_shadow' ||
      modCase.visibility === 'pending_hidden'
    ) {
      if (existing) {
        existing.objectVersion = event.objectVersion;
        existing.previewText = '[Comment retracted — content unavailable]';
        existing.status = 'retracted';
        existing.updatedAt = event.occurredAt;
      } else if (event.eventType !== 'comment_created') {
        this.previews.set(event.commentId, {
          notificationId: `notif_${event.commentId}`,
          commentId: event.commentId,
          targetType: event.targetType,
          targetId: event.targetId,
          objectVersion: event.objectVersion,
          authorName: event.payload.authorName ?? 'User',
          previewText: '[Comment retracted — content unavailable]',
          status: 'retracted',
          updatedAt: event.occurredAt,
        });
      }
      this.processedCount += 1;
      return true;
    }

    if (isPubliclySearchable(modCase)) {
      const snippet =
        comment.body.length > 72 ? `${comment.body.slice(0, 72)}...` : comment.body;
      this.previews.set(event.commentId, {
        notificationId: existing?.notificationId ?? `notif_${event.commentId}`,
        commentId: event.commentId,
        targetType: comment.targetType,
        targetId: comment.targetId,
        objectVersion: comment.version,
        authorName: comment.authorName,
        previewText: `${comment.authorName}: ${snippet}`,
        status: existing ? 'updated' : 'active',
        updatedAt: event.occurredAt,
      });
    }

    this.processedCount += 1;
    return true;
  }
}

export class SearchVectorProjection extends BaseProjection {
  readonly docs = new Map<string, SearchIndexedDoc>();

  constructor() {
    super('search_vector_index');
  }

  apply(event: OutboxEvent, store: DomainStore): boolean {
    if (!this.shouldAccept(event)) return false;
    if (event.eventType === 'reaction_updated') {
      this.processedCount += 1;
      return true;
    }

    const comment = store.comments.get(event.commentId);
    const modCase = store.moderationCases.get(event.commentId);

    if (
      event.retractionScope === 'full_retract' ||
      event.eventType === 'comment_deleted' ||
      event.eventType === 'comment_retracted' ||
      event.eventType === 'comment_edited' ||
      !comment ||
      !modCase ||
      !isPubliclySearchable(modCase)
    ) {
      this.docs.delete(event.commentId);
      this.processedCount += 1;
      return true;
    }

    const extraText = [
      comment.body,
      comment.extension?.kidFriendly ? 'kids family 带娃 儿童 亲子' : '',
      comment.extension?.strollerFriendly ? 'stroller 推车 无障碍' : '',
      comment.extension?.waitMinutes !== undefined && comment.extension.waitMinutes <= 25
        ? 'short wait 少排队 不排队'
        : '',
    ]
      .filter(Boolean)
      .join(' ');

    this.docs.set(event.commentId, {
      commentId: comment.id,
      targetType: comment.targetType,
      targetId: comment.targetId,
      objectVersion: comment.version,
      body: comment.body,
      tokens: tokenizeBilingualSearch(extraText),
      visitedAt: comment.extension?.visitedAt,
      waitMinutes: comment.extension?.waitMinutes,
      strollerFriendly: comment.extension?.strollerFriendly,
      kidFriendly: comment.extension?.kidFriendly,
    });

    this.processedCount += 1;
    return true;
  }

  search(query: string, targetId?: string): Array<{ doc: SearchIndexedDoc; score: number }> {
    const qTokens = tokenizeBilingualSearch(query);
    if (qTokens.size === 0) return [];
    const digitTokens = [...qTokens].filter((t) => /^\d+$/.test(t));
    const results: Array<{ doc: SearchIndexedDoc; score: number }> = [];

    for (const doc of this.docs.values()) {
      if (targetId && doc.targetId !== targetId) continue;
      if (digitTokens.length > 0 && !digitTokens.every((d) => doc.tokens.has(d))) {
        continue;
      }
      let hits = 0;
      for (const t of qTokens) {
        if (doc.tokens.has(t)) hits += 1;
      }
      if (hits > 0) {
        const score = Number((hits / qTokens.size).toFixed(4));
        results.push({ doc, score });
      }
    }

    return results.sort((a, b) => b.score - a.score || a.doc.commentId.localeCompare(b.doc.commentId));
  }
}

export class AISummaryCitationProjection extends BaseProjection {
  readonly summaries = new Map<string, AISummaryRecord>();

  constructor() {
    super('ai_summary_citations');
  }

  apply(event: OutboxEvent, store: DomainStore): boolean {
    if (!this.shouldAccept(event)) return false;
    if (event.eventType === 'reaction_updated') {
      this.processedCount += 1;
      return true;
    }

    const key = `${event.targetType}:${event.targetId}`;
    const prev = this.summaries.get(key);
    const recomputeCount = (prev?.recomputeCount ?? 0) + 1;

    // Recompute summary purely from current live searchable comments on this target
    const liveCitations: AICitationItem[] = [];
    for (const comment of store.comments.values()) {
      if (comment.targetType !== event.targetType || comment.targetId !== event.targetId) {
        continue;
      }
      const modCase = store.moderationCases.get(comment.id);
      if (!modCase || !isPubliclySearchable(modCase)) continue;
      const snippet =
        comment.body.length > 96 ? `${comment.body.slice(0, 96)}...` : comment.body;
      liveCitations.push({
        commentId: comment.id,
        objectVersion: comment.version,
        authorName: comment.authorName,
        snippet,
        visitedAt: comment.extension?.visitedAt,
        experienceEvidence: comment.provenance.experienceEvidence,
      });
    }

    if (liveCitations.length === 0) {
      this.summaries.set(key, {
        targetType: event.targetType,
        targetId: event.targetId,
        summaryText:
          'No verified public patron citations currently remain; summary quarantined until fresh evidence passes review.',
        citations: [],
        status: 'quarantined',
        recomputeCount,
        lastRecomputedAt: event.occurredAt,
      });
    } else {
      const topCitations = liveCitations.slice(0, 4);
      const summaryLines = topCitations.map(
        (c) => `[${c.commentId}@v${c.objectVersion}] ${c.snippet}`,
      );
      this.summaries.set(key, {
        targetType: event.targetType,
        targetId: event.targetId,
        summaryText: `Grounded summary from ${liveCitations.length} live verified comment(s): ${summaryLines.join(' | ')}`,
        citations: topCitations,
        status: prev ? 'recomputed' : 'fresh',
        recomputeCount,
        lastRecomputedAt: event.occurredAt,
      });
    }

    this.processedCount += 1;
    return true;
  }
}

export interface ZeroLeakageAuditReport {
  clean: boolean;
  leaksDetected: number;
  details: string[];
}

export class OutboxPropagator {
  private readonly store: DomainStore;
  private readonly counters: ShardedCounterStore;
  readonly readCache: ReadCacheProjection;
  readonly counterProjection: CounterProjection;
  readonly notificationPreviews: NotificationPreviewProjection;
  readonly searchIndex: SearchVectorProjection;
  readonly aiSummaries: AISummaryCitationProjection;

  private lastDispatchedSeq = 0;
  readonly deliveryMetrics: ProjectionDeliveryMetric[] = [];

  constructor(
    store: DomainStore,
    readService: HotThreadReadService,
    counters: ShardedCounterStore,
  ) {
    this.store = store;
    this.counters = counters;
    this.readCache = new ReadCacheProjection(readService);
    this.counterProjection = new CounterProjection(counters);
    this.notificationPreviews = new NotificationPreviewProjection();
    this.searchIndex = new SearchVectorProjection();
    this.aiSummaries = new AISummaryCitationProjection();
  }

  get allProjections(): BaseProjection[] {
    return [
      this.readCache,
      this.counterProjection,
      this.notificationPreviews,
      this.searchIndex,
      this.aiSummaries,
    ];
  }

  setPaused(projection: ProjectionName, paused: boolean): void {
    const target = this.getProjectionByName(projection);
    target.paused = paused;
  }

  propagatePending(): ProjectionDeliveryMetric[] {
    const newlyDispatched = this.store.outboxEvents.filter(
      (e) => e.seq > this.lastDispatchedSeq,
    );
    const batchMetrics: ProjectionDeliveryMetric[] = [];

    for (const evt of newlyDispatched) {
      for (const proj of this.allProjections) {
        if (proj.paused) {
          proj.pendingQueue.push(evt);
        } else {
          const metric = this.deliverToProjection(proj, evt);
          batchMetrics.push(metric);
        }
      }
      this.lastDispatchedSeq = evt.seq;
    }
    return batchMetrics;
  }

  flushProjection(projection: ProjectionName): ProjectionDeliveryMetric[] {
    const target = this.getProjectionByName(projection);
    target.paused = false;
    const queued = target.pendingQueue.splice(0, target.pendingQueue.length);
    const metrics: ProjectionDeliveryMetric[] = [];
    for (const evt of queued) {
      metrics.push(this.deliverToProjection(target, evt));
    }
    return metrics;
  }

  flushAll(): ProjectionDeliveryMetric[] {
    const out = this.propagatePending();
    for (const proj of this.allProjections) {
      if (!proj.paused && proj.pendingQueue.length > 0) {
        out.push(...this.flushProjection(proj.name));
      }
    }
    return out;
  }

  /**
   * Injects a raw out-of-order / stale outbox event directly into projections
   * to verify monotonic version watermarks reject stale resurrections.
   */
  replaySyntheticStaleEvent(staleEvent: OutboxEvent): Record<ProjectionName, boolean> {
    return {
      read_cache: this.readCache.apply(staleEvent, this.store),
      sharded_counters: this.counterProjection.apply(staleEvent, this.store),
      notification_previews: this.notificationPreviews.apply(staleEvent, this.store),
      search_vector_index: this.searchIndex.apply(staleEvent, this.store),
      ai_summary_citations: this.aiSummaries.apply(staleEvent, this.store),
    };
  }

  auditZeroLeakage(): ZeroLeakageAuditReport {
    const details: string[] = [];

    for (const [commentId, comment] of this.store.comments.entries()) {
      const modCase = this.store.moderationCases.get(commentId);
      const searchable = modCase ? isPubliclySearchable(modCase) : false;

      // 1. Read cache check
      const cached = this.readCache.activeVisibleComments.get(commentId);
      if (cached && (!searchable || cached.version !== comment.version || cached.body !== comment.body)) {
        details.push(
          `read_cache leak on ${commentId}: cached v${cached.version} vs authoritative v${comment.version} (${modCase?.lifecycle})`,
        );
      }

      // 2. Notification preview check
      const notif = this.notificationPreviews.previews.get(commentId);
      if (notif) {
        if (!searchable && notif.status !== 'retracted') {
          details.push(
            `notification_previews leak on ${commentId}: non-public comment still active in preview`,
          );
        }
        if (searchable && notif.objectVersion !== comment.version) {
          details.push(
            `notification_previews stale version on ${commentId}: preview v${notif.objectVersion} vs v${comment.version}`,
          );
        }
      }

      // 3. Search index check
      const indexed = this.searchIndex.docs.get(commentId);
      if (indexed && (!searchable || indexed.objectVersion !== comment.version || indexed.body !== comment.body)) {
        details.push(
          `search_vector_index leak on ${commentId}: indexed v${indexed.objectVersion} (${indexed.body}) vs authoritative v${comment.version}`,
        );
      }
    }

    // 4. AI Summary Citation check
    for (const summary of this.aiSummaries.summaries.values()) {
      for (const cite of summary.citations) {
        const authComment = this.store.comments.get(cite.commentId);
        const modCase = this.store.moderationCases.get(cite.commentId);
        if (!authComment || !modCase || !isPubliclySearchable(modCase)) {
          details.push(
            `ai_summary_citations leak on ${summary.targetId}: cites retracted/non-public ${cite.commentId}`,
          );
        } else if (cite.objectVersion !== authComment.version) {
          details.push(
            `ai_summary_citations stale version on ${summary.targetId}: cites ${cite.commentId}@v${cite.objectVersion} vs v${authComment.version}`,
          );
        }
      }
    }

    // 5. Sharded Counters check (authoritative public reply counts)
    const expectedRepliesByRoot = new Map<string, number>();
    for (const rel of this.store.relations.values()) {
      if (!rel.parentId) continue;
      const mc = this.store.moderationCases.get(rel.commentId);
      if (mc && (mc.lifecycle === 'public' || mc.lifecycle === 'reinstated')) {
        expectedRepliesByRoot.set(rel.rootId, (expectedRepliesByRoot.get(rel.rootId) ?? 0) + 1);
      }
    }
    for (const [rootId, expected] of expectedRepliesByRoot.entries()) {
      const actual = this.counters.getCounters('thread', rootId).replyCount;
      if (actual !== expected) {
        details.push(
          `sharded_counters drift on ${rootId}: counter replyCount=${actual} vs authoritative=${expected}`,
        );
      }
    }

    return {
      clean: details.length === 0,
      leaksDetected: details.length,
      details,
    };
  }

  private getProjectionByName(name: ProjectionName): BaseProjection {
    switch (name) {
      case 'read_cache':
        return this.readCache;
      case 'sharded_counters':
        return this.counterProjection;
      case 'notification_previews':
        return this.notificationPreviews;
      case 'search_vector_index':
        return this.searchIndex;
      case 'ai_summary_citations':
        return this.aiSummaries;
    }
  }

  private deliverToProjection(proj: BaseProjection, event: OutboxEvent): ProjectionDeliveryMetric {
    const start = performance.now();
    let accepted = false;
    if (proj instanceof ReadCacheProjection) accepted = proj.apply(event, this.store);
    else if (proj instanceof CounterProjection) accepted = proj.apply(event, this.store);
    else if (proj instanceof NotificationPreviewProjection) accepted = proj.apply(event, this.store);
    else if (proj instanceof SearchVectorProjection) accepted = proj.apply(event, this.store);
    else if (proj instanceof AISummaryCitationProjection) accepted = proj.apply(event, this.store);

    const latencyMs = Number(Math.max(0.01, performance.now() - start).toFixed(4));
    const metric: ProjectionDeliveryMetric = {
      eventId: event.eventId,
      commentId: event.commentId,
      objectVersion: event.objectVersion,
      projection: proj.name,
      latencyMs,
      droppedAsStale: !accepted,
    };
    this.deliveryMetrics.push(metric);
    return metric;
  }
}
