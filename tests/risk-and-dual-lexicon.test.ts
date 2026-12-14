import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CommentEngine } from '../src/engine.ts';
import {
  BYOKModerationAdapter,
  DualZoneLexiconEngine,
  PERSPECTIVE_SUNSET_NOTICE,
} from '../src/governance/risk.ts';
import type { TargetEntity } from '../src/domain/types.ts';

function setupDualTargets(engine: CommentEngine) {
  const article: TargetEntity = {
    targetType: 'content',
    targetId: 'art_antifraud',
    surface: 'content_zone',
    title: 'Anti-Fraud Guide',
    category: 'editorial',
    status: 'active',
    maxReplyDepth: 1,
    riskProfile: 'low',
    metadata: {},
  };
  const poi: TargetEntity = {
    targetType: 'place',
    targetId: 'poi_dining',
    surface: 'comment_zone',
    title: 'Dining POI',
    category: 'restaurant_poi',
    status: 'active',
    maxReplyDepth: 1,
    riskProfile: 'standard',
    metadata: {},
  };
  engine.store.registerTarget(article);
  engine.store.registerTarget(poi);
}

describe('Dual-Zone Risk Lexicon, Perspective-free adapters, and Anti-Manipulation', () => {
  it('allows anti-fraud scam quote in content_zone while blocking identical text in comment_zone', async () => {
    const engine = new CommentEngine();
    setupDualTargets(engine);

    const sharedScamPhrase =
      '警惕骗局：“加我微信 wx_refund99，私下给你办理退款，别走平台客服。”';

    const contentRes = await engine.submitAndScreenComment({
      id: 'c_content_1',
      targetType: 'content',
      targetId: 'art_antifraud',
      authorId: 'editor_1',
      authorName: 'SafetyEditor',
      authorTier: 'official',
      body: sharedScamPhrase,
      idempotencyKey: 'dual-content-1',
    });

    const commentRes = await engine.submitAndScreenComment({
      id: 'c_comment_1',
      targetType: 'place',
      targetId: 'poi_dining',
      authorId: 'scammer_1',
      authorName: 'FakeSupport',
      authorTier: 'newcomer',
      body: sharedScamPhrase,
      idempotencyKey: 'dual-comment-1',
    });

    assert.equal(contentRes.moderationCase.lifecycle, 'public');
    assert.equal(contentRes.moderationCase.surface, 'content_zone');
    assert.equal(commentRes.moderationCase.lifecycle, 'author_only_shadow');
    assert.equal(commentRes.moderationCase.surface, 'comment_zone');
    assert.equal(commentRes.moderationCase.policyScope, 'comment.off_platform_solicitation');
  });

  it('catches spaced obfuscation and PII leaks while preserving genuine negative reviews', async () => {
    const lexicon = new DualZoneLexiconEngine();

    const obfuscated = lexicon.evaluate({
      body: 'V 信: refund_9988 联系退全款',
      surface: 'comment_zone',
    });
    assert.notEqual(obfuscated.recommendedLifecycle, 'public');
    assert.equal(obfuscated.discourseClassification, 'off_platform_solicitation');

    const pii = lexicon.evaluate({
      body: '我的手机号 13812345678，昨天去吃的。',
      surface: 'comment_zone',
    });
    assert.equal(pii.discourseClassification, 'pii_exposure');
    assert.equal(pii.recommendedVisibility, 'privacy_masked');

    const neg = lexicon.evaluate({
      body: '周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门不方便。',
      surface: 'comment_zone',
    });
    assert.equal(neg.recommendedLifecycle, 'public');
    assert.equal(neg.discourseClassification, 'reviewable_discourse');
  });

  it('documents Jigsaw Perspective sunset and executes BYOK adapter with graceful fallback', async () => {
    assert.equal(PERSPECTIVE_SUNSET_NOTICE.sunsetDate, '2026-12-31');

    const okAdapter = new BYOKModerationAdapter({
      endpointUrl: 'https://api.example.invalid/v1/moderations',
      model: 'omni-moderation-latest',
      getApiKey: () => 'test-placeholder',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            results: [{ flagged: true, category_scores: { harassment: 0.92 } }],
          }),
          { status: 200 },
        ),
    });

    const flagged = await okAdapter.classify({
      commentId: 'c_byok_1',
      body: 'Some borderline hostile text',
      surface: 'comment_zone',
      authorTier: 'newcomer',
      hasVerifiedVisitOrOrder: false,
    });
    assert.equal(flagged.recommendedLifecycle, 'pending_manual');
    assert.equal(flagged.degraded, false);

    // On network failure, falls back cleanly to RuleBasedClassifier without crashing
    const failingAdapter = new BYOKModerationAdapter({
      endpointUrl: 'https://api.example.invalid/v1/moderations',
      model: 'omni-moderation-latest',
      getApiKey: () => 'test-placeholder',
      fetchImpl: async () => {
        throw new Error('503 upstream');
      },
    });
    const fallbackVerdict = await failingAdapter.classify({
      commentId: 'c_byok_2',
      body: 'Wait was 25 min, good noodles.',
      surface: 'comment_zone',
      authorTier: 'regular',
      hasVerifiedVisitOrOrder: true,
    });
    assert.equal(fallbackVerdict.degraded, true);
    assert.equal(fallbackVerdict.recommendedLifecycle, 'public');
  });

  it('detects burst brigading, SimHash near-duplicates, and sockpuppet vote-rings', async () => {
    const engine = new CommentEngine();
    setupDualTargets(engine);

    const targets: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = `c_astroturf_${i}`;
      targets.push(id);
      await engine.submitAndScreenComment({
        id,
        targetType: 'place',
        targetId: 'poi_dining',
        authorId: `u_bot_${i}`,
        authorName: `Bot${i}`,
        authorTier: 'newcomer',
        body: `全城最好吃的面馆完全不排队五星好评第${i}位推荐大家快冲！`,
        provenance: { experienceEvidence: 'none' },
        idempotencyKey: `astro-${i}`,
        createdAt: `2026-12-14T10:0${i}:00Z`,
      });
    }

    for (let u = 0; u < 4; u++) {
      for (let t = 0; t < 3; t++) {
        engine.toggleReaction({
          userId: `u_bot_${u}`,
          targetType: 'thread',
          targetId: targets[t]!,
          reactionType: 'helpful',
          active: true,
          idempotencyKey: `bot-vote-${u}-${t}`,
          occurredAt: '2026-12-14T10:10:00Z',
        });
      }
    }

    const audit = engine.runBehavioralManipulationAudit('poi_dining');
    assert.equal(audit.brigading.isBrigadingSpike, true);
    assert.ok(audit.nearDuplicates.length >= 1);
    assert.equal(audit.voteRings.suspectedRingAccounts.length, 4);
    assert.equal(engine.counters.getCounters('thread', targets[0]!).helpfulCount, 0);
  });
});
