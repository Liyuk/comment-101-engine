import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSeededEngine } from '../src/fixtures/seed-20261214.ts';
import type { OutboxEvent } from '../src/domain/types.ts';

describe('Transactional Outbox & 5-Projection Retraction Propagator', () => {
  it('propagates edits and retractions across all 5 projections with zero stale leaks', async () => {
    const engine = await createSeededEngine();

    // Confirm landmark claim exists before edit/delete
    assert.ok(engine.propagator.searchIndex.search('蒸蛋', 'poi_harbor_noodle').length === 1);
    const preNotif = engine.propagator.notificationPreviews.previews.get('c_poi_wait_20');
    assert.ok(preNotif?.previewText.includes('20分钟'));
    const preSummary = engine.propagator.aiSummaries.summaries.get('place:poi_harbor_noodle');
    assert.ok(preSummary?.citations.some((c) => c.commentId === 'c_poi_wait_20'));

    // Edit v1 -> v2 (changes claim from 20 min to 45 min)
    await engine.editAndRescreenComment({
      commentId: 'c_poi_wait_20',
      expectedVersion: 1,
      editorId: 'u_parent_lin',
      newBody: '更正：周末排队已升至45分钟，蒸蛋仍有供应。',
      extension: { visitedAt: '2026-12-14', waitMinutes: 45 },
    });

    const postEditSearch20 = engine.propagator.searchIndex
      .search('20分钟', 'poi_harbor_noodle')
      .filter((r) => r.doc.commentId === 'c_poi_wait_20');
    assert.equal(postEditSearch20.length, 0);
    assert.equal(engine.propagator.searchIndex.search('45分钟', 'poi_harbor_noodle').length, 1);

    // Delete v2 -> all 5 projections scrub it immediately
    engine.stateMachine.userDeleteComment({
      commentId: 'c_poi_wait_20',
      expectedVersion: 2,
      actorId: 'u_parent_lin',
    });
    engine.propagator.propagatePending();

    assert.equal(engine.propagator.readCache.activeVisibleComments.has('c_poi_wait_20'), false);
    assert.equal(engine.propagator.searchIndex.docs.has('c_poi_wait_20'), false);
    const postDelNotif = engine.propagator.notificationPreviews.previews.get('c_poi_wait_20');
    assert.equal(postDelNotif?.status, 'retracted');
    assert.equal(postDelNotif?.previewText.includes('45分钟'), false);
    const postDelSummary = engine.propagator.aiSummaries.summaries.get('place:poi_harbor_noodle');
    assert.equal(postDelSummary?.citations.some((c) => c.commentId === 'c_poi_wait_20'), false);
    assert.equal(engine.propagator.auditZeroLeakage().leaksDetected, 0);
  });

  it('supports pausing individual projections and drops stale out-of-order replays monotonically', async () => {
    const engine = await createSeededEngine();

    // Pause search_vector_index while retracting c_poi_en_stroller
    engine.propagator.setPaused('search_vector_index', true);

    engine.stateMachine.userDeleteComment({
      commentId: 'c_poi_en_stroller',
      expectedVersion: 1,
      actorId: 'u_parent_maya',
    });
    engine.propagator.propagatePending();

    // While paused, search index still holds queued update until flushed
    assert.equal(engine.propagator.searchIndex.pendingQueue.length, 1);
    assert.equal(engine.propagator.auditZeroLeakage().clean, false);

    // Flush search index -> lag clears & leaks drop to 0
    engine.propagator.flushProjection('search_vector_index');
    assert.equal(engine.propagator.searchIndex.docs.has('c_poi_en_stroller'), false);
    assert.equal(engine.propagator.auditZeroLeakage().leaksDetected, 0);

    // Replay synthetic stale v1 event after edit/retraction -> all 5 projections drop it!
    await engine.editAndRescreenComment({
      commentId: 'c_poi_wait_20',
      expectedVersion: 1,
      editorId: 'u_parent_lin',
      newBody: 'Edited v2 text',
    });

    const staleV1: OutboxEvent = {
      eventId: 'evt_stale_replay',
      seq: 999999,
      commentId: 'c_poi_wait_20',
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      objectVersion: 1,
      eventType: 'comment_published',
      retractionScope: 'none',
      occurredAt: '2026-12-14T15:00:00Z',
      payload: {
        body: 'Old v1 text',
        authorId: 'u_parent_lin',
        authorName: 'Lin',
        lifecycle: 'public',
        visibility: 'public_visible',
      },
    };
    const outcomes = engine.propagator.replaySyntheticStaleEvent(staleV1);
    for (const accepted of Object.values(outcomes)) {
      assert.equal(accepted, false);
    }
  });
});
