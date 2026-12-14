import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CommentEngine } from '../src/engine.ts';
import { DomainInvariantError } from '../src/domain/store.ts';
import type { TargetEntity } from '../src/domain/types.ts';

function setupPlaceTarget(engine: CommentEngine, maxReplyDepth: 0 | 1 | 3 = 1): TargetEntity {
  const target: TargetEntity = {
    targetType: 'place',
    targetId: 'poi_test_1',
    surface: 'comment_zone',
    title: 'Test Dining POI',
    category: 'restaurant_poi',
    status: 'active',
    maxReplyDepth,
    riskProfile: 'standard',
    metadata: {},
  };
  engine.store.registerTarget(target);
  return target;
}

describe('Domain separation, reply depth, and non-boolean moderation state machine', () => {
  it('enforces idempotencyKey deduplication and separated domain records', async () => {
    const engine = new CommentEngine();
    setupPlaceTarget(engine, 1);

    const first = await engine.submitAndScreenComment({
      id: 'c_1',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_1',
      authorName: 'Alice',
      body: 'Short wait ~15 mins on Sunday morning, stroller friendly ramp.',
      idempotencyKey: 'idem-create-1',
      createdAt: '2026-12-14T08:00:00Z',
    });

    const replay = await engine.submitAndScreenComment({
      id: 'c_1_dup',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_1',
      authorName: 'Alice',
      body: 'Short wait ~15 mins on Sunday morning, stroller friendly ramp.',
      idempotencyKey: 'idem-create-1',
      createdAt: '2026-12-14T08:00:05Z',
    });

    assert.equal(first.deduplicated, false);
    assert.equal(replay.deduplicated, true);
    assert.equal(engine.store.comments.size, 1);
    assert.equal(replay.comment.id, 'c_1');
    assert.equal('helpfulCount' in first.comment, false);
    assert.equal('lifecycle' in first.comment, false);
    assert.ok(engine.store.moderationCases.get('c_1'));
    assert.ok(engine.store.relations.get('c_1'));
  });

  it('enforces maxReplyDepth=1 and preserves replyToUserId when flattened', async () => {
    const engine = new CommentEngine();
    setupPlaceTarget(engine, 1);

    await engine.submitAndScreenComment({
      id: 'c_root',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_root',
      authorName: 'RootParent',
      body: 'Wait time was 20 mins with kids menu available.',
      idempotencyKey: 'idem-root',
    });

    await engine.submitAndScreenComment({
      id: 'c_reply_1',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_child_1',
      authorName: 'ChildOne',
      parentId: 'c_root',
      body: 'Are highchairs available after noon?',
      idempotencyKey: 'idem-r1',
    });

    await assert.rejects(
      async () => {
        await engine.submitAndScreenComment({
          id: 'c_reply_2_blocked',
          targetType: 'place',
          targetId: 'poi_test_1',
          authorId: 'u_child_2',
          authorName: 'ChildTwo',
          parentId: 'c_reply_1',
          body: 'Replying directly at depth 2 without flattening.',
          idempotencyKey: 'idem-r2-block',
        });
      },
      (err: unknown) => err instanceof DomainInvariantError && err.code === 'REPLY_DEPTH_EXCEEDED',
    );

    const flattened = await engine.submitAndScreenComment({
      id: 'c_reply_2_flat',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_root',
      authorName: 'RootParent',
      parentId: 'c_reply_1',
      flattenDeepRepliesToRoot: true,
      replyToCommentId: 'c_reply_1',
      replyToUserId: 'u_child_1',
      body: 'Yes, six wooden highchairs by the window.',
      idempotencyKey: 'idem-r2-flat',
    });

    const rel = engine.store.relations.get(flattened.comment.id)!;
    assert.equal(rel.depth, 1);
    assert.equal(rel.parentId, 'c_root');
    assert.equal(rel.rootId, 'c_root');
    assert.equal(rel.replyToCommentId, 'c_reply_1');
    assert.equal(rel.replyToUserId, 'u_child_1');
  });

  it('rejects stale async callbacks via expectedVersion and invalid state transitions', async () => {
    const engine = new CommentEngine();
    setupPlaceTarget(engine, 1);

    await engine.submitAndScreenComment({
      id: 'c_ver',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_ver',
      authorName: 'VerAuthor',
      body: 'Wait is 20 minutes right now.',
      idempotencyKey: 'idem-ver-1',
    });

    // Author edits -> version becomes 2
    await engine.editAndRescreenComment({
      commentId: 'c_ver',
      expectedVersion: 1,
      editorId: 'u_ver',
      newBody: 'Updated: wait is now 45 minutes.',
    });

    const staleEditCb = engine.stateMachine.transition({
      commentId: 'c_ver',
      expectedVersion: 1,
      toLifecycle: 'hidden',
      actorId: 'delayed_worker',
      actorRole: 'classifier',
      verdictSource: 'auto_screen',
      reasonCode: 'stale_v1_reject',
    });

    assert.equal(staleEditCb.accepted, false);
    assert.equal(staleEditCb.code, 'STALE_VERSION_MISMATCH');

    // Now delete at v2 -> terminal deleted_by_user
    const del = engine.stateMachine.userDeleteComment({
      commentId: 'c_ver',
      expectedVersion: 2,
      actorId: 'u_ver',
    });
    assert.equal(del.accepted, true);

    const resurrectAttempt = engine.stateMachine.transition({
      commentId: 'c_ver',
      expectedVersion: 2,
      toLifecycle: 'public',
      actorId: 'late_moderator',
      actorRole: 'reviewer_l1',
      verdictSource: 'human_first_review',
      reasonCode: 'late_approve',
    });
    assert.equal(resurrectAttempt.accepted, false);
    assert.equal(resurrectAttempt.code, 'INVALID_STATE_TRANSITION');
    assert.equal(engine.store.moderationCases.get('c_ver')!.lifecycle, 'deleted_by_user');
    assert.equal(engine.store.moderationCases.get('c_ver')!.rejectedCallbacks.length, 2);
  });

  it('handles appeals (reinstated vs upheld) and keeps merchant-disputed reviews visible', async () => {
    const engine = new CommentEngine();
    setupPlaceTarget(engine, 1);

    await engine.submitAndScreenComment({
      id: 'c_neg',
      targetType: 'place',
      targetId: 'poi_test_1',
      authorId: 'u_diner',
      authorName: 'Diner',
      body: 'Wait was 50 minutes and soup was salty.',
      idempotencyKey: 'idem-neg-1',
    });

    const dispute = engine.stateMachine.fileMerchantDispute({
      commentId: 'c_neg',
      expectedVersion: 1,
      merchantId: 'm_1',
      reason: 'Disputing wait time claim',
    });
    assert.equal(dispute.accepted, true);
    assert.equal(engine.store.moderationCases.get('c_neg')!.lifecycle, 'public');
    assert.equal(engine.store.moderationCases.get('c_neg')!.visibility, 'merchant_disputed_visible');

    // Dismiss dispute -> remains public_visible
    const dismiss = engine.stateMachine.resolveMerchantDispute({
      commentId: 'c_neg',
      expectedVersion: 1,
      reviewerId: 'l2_1',
      outcome: 'dismiss_keep_review',
      reasonCode: 'receipt_confirmed',
    });
    assert.equal(dismiss.accepted, true);
    assert.equal(engine.store.moderationCases.get('c_neg')!.visibility, 'public_visible');

    // Fold -> appeal -> reinstate
    engine.stateMachine.transition({
      commentId: 'c_neg',
      expectedVersion: 1,
      toLifecycle: 'folded',
      actorId: 'l1_1',
      actorRole: 'reviewer_l1',
      verdictSource: 'human_first_review',
      reasonCode: 'over_fold',
    });
    engine.stateMachine.fileAppeal({
      commentId: 'c_neg',
      expectedVersion: 1,
      authorId: 'u_diner',
      reasonCode: 'authentic_review',
    });
    const reinstated = engine.stateMachine.resolveAppeal({
      commentId: 'c_neg',
      expectedVersion: 1,
      reviewerId: 'l2_1',
      decision: 'reinstate',
      reasonCode: 'overturned_on_appeal',
    });
    assert.equal(reinstated.accepted, true);
    assert.equal(engine.store.moderationCases.get('c_neg')!.lifecycle, 'reinstated');
    assert.equal(engine.store.moderationCases.get('c_neg')!.appealStatus, 'reinstated');

    engine.stateMachine.recordQualityAudit({
      commentId: 'c_neg',
      auditorId: 'qa_1',
      falsePositive: true,
      falseNegative: false,
      notes: 'L1 fold was false positive before appeal.',
    });
    const audit = engine.stateMachine.summarizeStratifiedAudits();
    assert.equal(audit.auditedTotal, 1);
    assert.equal(audit.falsePositives, 1);
  });
});
