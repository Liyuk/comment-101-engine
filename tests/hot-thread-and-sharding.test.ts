import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CommentEngine } from '../src/engine.ts';
import { createSeededEngine } from '../src/fixtures/seed-20261214.ts';
import { MockMLClassifier } from '../src/governance/risk.ts';

describe('Hot-thread single-flight coalescing, sharded counters, ranking, and circuit breaker', () => {
  it('coalesces 500 concurrent reads into 1 backend query with 0 counter drift', async () => {
    const engine = await createSeededEngine();
    engine.readService.resetStats();
    engine.readService.invalidateTarget('place', 'poi_harbor_noodle');

    const results = await Promise.all(
      Array.from({ length: 500 }, () =>
        engine.readService.readThreadPage({
          targetType: 'place',
          targetId: 'poi_harbor_noodle',
          sortMode: 'evidence',
          limit: 10,
          simulatedDbDelayMs: 3,
        }),
      ),
    );

    assert.equal(results.length, 500);
    assert.equal(engine.readService.stats.backendQueriesExecuted, 1);
    assert.equal(engine.readService.stats.coalescedRequests, 499);

    // Verify 8-shard counter distribution + rebuild accuracy
    for (let i = 0; i < 40; i++) {
      engine.toggleReaction({
        userId: `u_shard_${i}`,
        targetType: 'thread',
        targetId: 'c_poi_en_stroller',
        reactionType: 'like',
        active: true,
        idempotencyKey: `shard-like-${i}`,
      });
      // Duplicate idempotent retry
      engine.toggleReaction({
        userId: `u_shard_${i}`,
        targetType: 'thread',
        targetId: 'c_poi_en_stroller',
        reactionType: 'like',
        active: true,
        idempotencyKey: `shard-like-${i}`,
      });
    }

    const beforeRebuild = engine.counters.getCounters('thread', 'c_poi_en_stroller').likeCount;
    assert.equal(beforeRebuild, 40);
    engine.counters.rebuildFromAuthoritative(
      engine.store.userReactions.values(),
      engine.store.relations.values(),
      engine.store.moderationCases,
    );
    const afterRebuild = engine.counters.getCounters('thread', 'c_poi_en_stroller').likeCount;
    assert.equal(afterRebuild, 40);
  });

  it('paginates deterministically via composite (sortScore, commentId) cursor with 0 duplicates/skips', async () => {
    const engine = await createSeededEngine();
    for (let i = 0; i < 5; i++) {
      await engine.submitAndScreenComment({
        id: `c_pag_${i}`,
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: `u_p_${i}`,
        authorName: `P${i}`,
        body: `Verified dining check #${i}: short 15 min wait and stroller ramp.`,
        provenance: { experienceEvidence: 'verified_visit' },
        extension: { waitMinutes: 15, strollerFriendly: true },
        idempotencyKey: `pag-${i}`,
        createdAt: `2026-12-13T10:0${i}:00Z`,
      });
    }

    const seen: string[] = [];
    let cursor: string | null = null;
    while (true) {
      const page = await engine.readService.readThreadPage({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        sortMode: 'evidence',
        cursor,
        limit: 2,
      });
      seen.push(...page.items.map((x) => x.comment.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }

    const full = await engine.readService.readThreadPage({
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      sortMode: 'evidence',
      limit: 50,
    });
    assert.equal(seen.length, full.totalTopLevelCount);
    assert.equal(new Set(seen).size, seen.length);
  });

  it('applies risk-tiered circuit breaker degradation under classifier outages', async () => {
    const engine = new CommentEngine({ failureThreshold: 2 });
    engine.store.registerTarget({
      targetType: 'place',
      targetId: 'poi_cb',
      surface: 'comment_zone',
      title: 'CB POI',
      category: 'restaurant_poi',
      status: 'active',
      maxReplyDepth: 1,
      riskProfile: 'standard',
      metadata: {},
    });

    const ml = engine.classifier as MockMLClassifier;
    ml.outageMode = true;

    const r1 = await engine.submitAndScreenComment({
      id: 'c_cb_1',
      targetType: 'place',
      targetId: 'poi_cb',
      authorId: 'u_new_1',
      authorName: 'New1',
      authorTier: 'newcomer',
      body: 'Promo code at https://sketchy.example.invalid',
      provenance: { experienceEvidence: 'none' },
      idempotencyKey: 'cb-1',
    });
    const r2 = await engine.submitAndScreenComment({
      id: 'c_cb_2',
      targetType: 'place',
      targetId: 'poi_cb',
      authorId: 'u_new_2',
      authorName: 'New2',
      authorTier: 'newcomer',
      body: 'DM me on telegram for refund',
      provenance: { experienceEvidence: 'none' },
      idempotencyKey: 'cb-2',
    });
    assert.equal(engine.circuitBreaker.state, 'open');
    assert.equal(r1.moderationCase.lifecycle, 'pending_manual');
    assert.equal(r2.moderationCase.lifecycle, 'pending_manual');

    const rLow = await engine.submitAndScreenComment({
      id: 'c_cb_low',
      targetType: 'place',
      targetId: 'poi_cb',
      authorId: 'u_trusted',
      authorName: 'Trusted',
      authorTier: 'trusted_local',
      body: 'Quiet weekday lunch, 10 minute wait.',
      provenance: { experienceEvidence: 'verified_visit' },
      idempotencyKey: 'cb-low',
    });
    assert.equal(rLow.moderationCase.lifecycle, 'public');
    assert.equal(rLow.screening.degradationPolicyApplied, 'degraded_low_risk_async_audit');
    assert.equal(rLow.screening.needsAsyncAudit, true);
  });
});
