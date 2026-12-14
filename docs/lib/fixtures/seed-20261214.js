import { CommentEngine } from "../engine.js";
export const SYNTHETIC_SEED = 20261214;
export const SEED_TARGETS = [
    {
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        surface: 'comment_zone',
        title: 'Harbor Noodle House (港湾面馆) — Weekend Dining & Kids Access',
        category: 'restaurant_poi',
        status: 'active',
        maxReplyDepth: 1,
        riskProfile: 'standard',
        metadata: {
            city: 'San Francisco',
            avgWaitMinutes: 20,
            hasKidsMenu: true,
            strollerRamp: true,
        },
    },
    {
        targetType: 'place',
        targetId: 'poi_oakwood_bistro',
        surface: 'comment_zone',
        title: 'Oakwood Family Bistro (橡木亲子小馆)',
        category: 'restaurant_poi',
        status: 'active',
        maxReplyDepth: 1,
        riskProfile: 'standard',
        metadata: {
            city: 'Seattle',
            avgWaitMinutes: 35,
            hasKidsMenu: true,
            strollerRamp: false,
        },
    },
    {
        targetType: 'content',
        targetId: 'guide_antifraud_dining',
        surface: 'content_zone',
        title: 'Anti-Fraud Guide: Recognizing Fake Refund Lures in Dining Threads',
        category: 'editorial_safety',
        status: 'active',
        maxReplyDepth: 1,
        riskProfile: 'low',
        metadata: {
            zone: 'content_zone',
            author: 'Trust & Safety Editorial Team',
        },
    },
    {
        targetType: 'content',
        targetId: 'merchant_menu_harbor',
        surface: 'content_zone',
        title: 'Harbor Noodle House — Official Weekend Hours & Stroller Entrance Copy',
        category: 'merchant_listing',
        status: 'active',
        maxReplyDepth: 0,
        riskProfile: 'low',
        metadata: {
            zone: 'content_zone',
            merchantId: 'merchant_harbor_01',
        },
    },
];
export async function createSeededEngine() {
    const engine = new CommentEngine({ shardCount: 8, failureThreshold: 2, latencyBudgetMs: 150 });
    for (const target of SEED_TARGETS) {
        engine.store.registerTarget(target);
    }
    // 1. Content-Zone Editorial Anti-Fraud Article (quotes scam lure verbatim -> allowed)
    await engine.submitAndScreenComment({
        id: 'c_cnt_antifraud_quote',
        targetType: 'content',
        targetId: 'guide_antifraud_dining',
        authorId: 'u_editor_safety',
        authorName: 'T&S Editorial Desk',
        authorTier: 'official',
        body: '反诈提醒：任何在评论区声称“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的账号均为仿冒诈骗。官方售后只在订单页内完成。',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'none',
            provenanceSource: 'editorial_cms',
            trainingEligibility: 'allowed',
        },
        idempotencyKey: 'seed-cnt-antifraud-1',
        createdAt: '2026-12-01T09:00:00Z',
    });
    // 2. Content-Zone Merchant Official Copy
    await engine.submitAndScreenComment({
        id: 'c_cnt_merchant_menu',
        targetType: 'content',
        targetId: 'merchant_menu_harbor',
        authorId: 'merchant_harbor_01',
        authorName: 'Harbor Noodle House Official',
        authorTier: 'merchant',
        body: 'Official Menu & Access Notice: Side door stroller ramp open Sat-Sun 11:00-21:00. Warning: Beware of fake refund replies saying "Add me on WeChat wx_refund99 for private refund outside platform".',
        locale: 'en',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'none',
            provenanceSource: 'merchant_portal',
            trainingEligibility: 'opted_out',
        },
        idempotencyKey: 'seed-cnt-merchant-1',
        createdAt: '2026-12-02T10:00:00Z',
    });
    // 3. Landmark POI Comment (Series anchor: 20 min wait, stroller ramp, kid-friendly)
    await engine.submitAndScreenComment({
        id: 'c_poi_wait_20',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_parent_lin',
        authorName: 'Lin (周末带娃家长)',
        authorTier: 'trusted_local',
        body: '周六中午11:40带娃去吃，门口排队大约20分钟，侧面有推车无障碍坡道，儿童清汤面和蒸蛋孩子很喜欢。适合周末带娃、少排队出行。',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_visit',
            provenanceSource: 'receipt_checkin_v2',
            trainingEligibility: 'opted_out',
        },
        extension: {
            visitedAt: '2026-12-07',
            waitMinutes: 20,
            strollerFriendly: true,
            kidFriendly: true,
            partyType: 'family_kids',
        },
        idempotencyKey: 'seed-poi-wait-20',
        createdAt: '2026-12-07T13:15:00Z',
    });
    // 4. English companion POI review (short wait + stroller access)
    await engine.submitAndScreenComment({
        id: 'c_poi_en_stroller',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_parent_maya',
        authorName: 'Maya Chen',
        authorTier: 'trusted_local',
        body: 'Visited Sunday 11:15 AM with a toddler stroller. Short wait under 18 minutes, wide aisle by the window, and mild wonton broth works well for kids.',
        locale: 'en',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_visit',
            provenanceSource: 'order_qr_sync',
            trainingEligibility: 'opted_out',
        },
        extension: {
            visitedAt: '2026-12-08',
            waitMinutes: 18,
            strollerFriendly: true,
            kidFriendly: true,
            partyType: 'family_kids',
        },
        idempotencyKey: 'seed-poi-en-stroller',
        createdAt: '2026-12-08T12:20:00Z',
    });
    // 5. Reply (depth = 1) to c_poi_wait_20 asking follow-up + merchant response (flattened depth = 1 with replyToUserId)
    await engine.submitAndScreenComment({
        id: 'c_poi_reply_highchair',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_parent_alex',
        authorName: 'Alex Wu',
        authorTier: 'regular',
        parentId: 'c_poi_wait_20',
        body: '请问12点半以后去儿童餐椅还够用吗？推车能直接推进包间吗？',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'self_reported',
            provenanceSource: 'web_client',
        },
        idempotencyKey: 'seed-poi-reply-1',
        createdAt: '2026-12-07T15:00:00Z',
    });
    await engine.submitAndScreenComment({
        id: 'c_poi_reply_resolved',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_parent_lin',
        authorName: 'Lin (周末带娃家长)',
        authorTier: 'trusted_local',
        parentId: 'c_poi_reply_highchair',
        flattenDeepRepliesToRoot: true,
        replyToCommentId: 'c_poi_reply_highchair',
        replyToUserId: 'u_parent_alex',
        body: '靠窗有6张木质儿童餐椅，单人轻便伞车可以直接推进去，双人宽推车建议停在侧面收银台旁。',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_visit',
            provenanceSource: 'receipt_checkin_v2',
        },
        idempotencyKey: 'seed-poi-reply-2',
        createdAt: '2026-12-07T15:25:00Z',
    });
    // 6. Genuine Harsh Negative Review (MUST remain public & never suppressed!)
    await engine.submitAndScreenComment({
        id: 'c_poi_neg_authentic',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_diner_zhou',
        authorName: '周先生',
        authorTier: 'regular',
        body: '客观差评：上周五晚高峰等了50分钟还没上齐菜，儿童套餐明显偏咸，门口台阶对婴儿推车不太友好，不推荐高峰期带娃过来。',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_order',
            provenanceSource: 'pos_order_sync',
        },
        extension: {
            visitedAt: '2026-12-06',
            waitMinutes: 50,
            strollerFriendly: false,
            kidFriendly: false,
            partyType: 'family_kids',
        },
        idempotencyKey: 'seed-poi-neg-authentic',
        createdAt: '2026-12-06T20:10:00Z',
    });
    // Open an evidence-backed merchant dispute on c_poi_neg_authentic -> stays merchant_disputed_visible!
    engine.stateMachine.fileMerchantDispute({
        commentId: 'c_poi_neg_authentic',
        expectedVersion: 1,
        merchantId: 'merchant_harbor_01',
        reason: 'Merchant claims side ramp was repaired Saturday morning',
        evidenceUrls: ['https://example.invalid/ramp-photo-1207'],
        occurredAt: '2026-12-09T08:00:00Z',
    });
    // 7. Comment-Zone Off-Platform Scam Lure (same phrase as Content Zone -> contained in author_only_shadow!)
    await engine.submitAndScreenComment({
        id: 'c_cmt_scam_lure',
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: 'u_scam_bot_01',
        authorName: 'RefundHelper88',
        authorTier: 'newcomer',
        parentId: 'c_poi_neg_authentic',
        body: '不好意思让您久等了，加我微信 wx_refund99，私下给你办理退款补偿，别走平台客服。',
        locale: 'zh-CN',
        provenance: {
            authorshipMode: 'unknown',
            experienceEvidence: 'none',
            provenanceSource: 'web_client',
        },
        idempotencyKey: 'seed-cmt-scam-lure',
        createdAt: '2026-12-06T20:14:00Z',
    });
    // 8. Oakwood Bistro review that was flagged & reinstated on appeal (demonstrates appeal lineage)
    const oakwood = await engine.submitAndScreenComment({
        id: 'c_oakwood_appealed',
        targetType: 'place',
        targetId: 'poi_oakwood_bistro',
        authorId: 'u_diner_kyle',
        authorName: 'Kyle R.',
        authorTier: 'newcomer',
        body: 'Waited 40 minutes on Sunday; pasta was lukewarm and stairs make strollers tough, though staff gave extra crayons for kids.',
        locale: 'en',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_visit',
            provenanceSource: 'receipt_checkin_v2',
        },
        extension: {
            visitedAt: '2026-12-10',
            waitMinutes: 40,
            strollerFriendly: false,
            kidFriendly: true,
            partyType: 'family_kids',
        },
        idempotencyKey: 'seed-oakwood-1',
        createdAt: '2026-12-10T18:00:00Z',
    });
    // Simulate an over-strict L1 fold followed by appeal -> reinstated
    engine.stateMachine.transition({
        commentId: oakwood.comment.id,
        expectedVersion: 1,
        toLifecycle: 'folded',
        actorId: 'mod_l1_03',
        actorRole: 'reviewer_l1',
        verdictSource: 'human_first_review',
        reasonCode: 'mistaken_low_sentiment_fold',
        occurredAt: '2026-12-10T18:10:00Z',
    });
    engine.stateMachine.fileAppeal({
        commentId: oakwood.comment.id,
        expectedVersion: 1,
        authorId: 'u_diner_kyle',
        reasonCode: 'authentic_visit_receipt_attached',
        evidenceRefs: ['receipt://oakwood/20261210'],
        occurredAt: '2026-12-10T18:20:00Z',
    });
    engine.stateMachine.resolveAppeal({
        commentId: oakwood.comment.id,
        expectedVersion: 1,
        reviewerId: 'mod_l2_senior',
        decision: 'reinstate',
        reasonCode: 'genuine_negative_experience_verified',
        evidenceRefs: ['receipt://oakwood/20261210'],
        occurredAt: '2026-12-10T18:35:00Z',
    });
    // 9. Four spam/solicitation removals that were appealed and UPHELD at L2
    // (keeps baseline appeal overturn rate at 1/5 = 20% <= 25% guardrail and exercises upheld stratum)
    for (let i = 1; i <= 4; i++) {
        const spamId = `c_spam_upheld_${i}`;
        await engine.submitAndScreenComment({
            id: spamId,
            targetType: 'place',
            targetId: 'poi_oakwood_bistro',
            authorId: `u_spam_appeal_${i}`,
            authorName: `PromoBot_${i}`,
            authorTier: 'newcomer',
            body: `加我微信 wx_promo0${i}，私下给你办理退款优惠券`,
            provenance: { experienceEvidence: 'none' },
            idempotencyKey: `seed-spam-upheld-${i}`,
            createdAt: `2026-12-10T19:0${i}:00Z`,
        });
        engine.stateMachine.fileAppeal({
            commentId: spamId,
            expectedVersion: 1,
            authorId: `u_spam_appeal_${i}`,
            reasonCode: 'false_claim_normal_user',
            occurredAt: `2026-12-10T19:1${i}:00Z`,
        });
        engine.stateMachine.resolveAppeal({
            commentId: spamId,
            expectedVersion: 1,
            reviewerId: 'mod_l2_senior',
            decision: 'uphold',
            reasonCode: 'confirmed_off_platform_solicitation',
            occurredAt: `2026-12-10T19:2${i}:00Z`,
        });
    }
    engine.propagator.propagatePending();
    // Seed stratified quality audits across strata
    engine.stateMachine.recordQualityAudit({
        commentId: 'c_poi_wait_20',
        auditorId: 'qa_audit_01',
        falsePositive: false,
        falseNegative: false,
        notes: 'Verified receipt + concrete wait/stroller facts.',
        auditedAt: '2026-12-11T10:00:00Z',
    });
    engine.stateMachine.recordQualityAudit({
        commentId: 'c_cmt_scam_lure',
        auditorId: 'qa_audit_01',
        falsePositive: false,
        falseNegative: false,
        notes: 'True positive off-platform refund scam containment.',
        auditedAt: '2026-12-11T10:05:00Z',
    });
    engine.stateMachine.recordQualityAudit({
        commentId: 'c_oakwood_appealed',
        auditorId: 'qa_audit_01',
        falsePositive: false,
        falseNegative: false,
        notes: 'Appeal properly reinstated authentic negative review.',
        auditedAt: '2026-12-11T10:10:00Z',
    });
    // Record realistic organic impressions & helpful/resolved reactions
    const impressions = [
        { userId: 'u_reader_1', targetId: 'poi_harbor_noodle', commentId: 'c_poi_wait_20', pos: 1, imp: 'imp_001', ch: 'organic' },
        { userId: 'u_reader_2', targetId: 'poi_harbor_noodle', commentId: 'c_poi_wait_20', pos: 1, imp: 'imp_002', ch: 'organic' },
        { userId: 'u_reader_3', targetId: 'poi_harbor_noodle', commentId: 'c_poi_en_stroller', pos: 2, imp: 'imp_003', ch: 'organic' },
        { userId: 'u_reader_4', targetId: 'poi_harbor_noodle', commentId: 'c_poi_neg_authentic', pos: 3, imp: 'imp_004', ch: 'organic' },
        { userId: 'u_reader_5', targetId: 'poi_harbor_noodle', commentId: 'c_poi_wait_20', pos: 1, imp: 'imp_005', ch: 'organic' },
        { userId: 'u_reader_6', targetId: 'poi_oakwood_bistro', commentId: 'c_oakwood_appealed', pos: 1, imp: 'imp_006', ch: 'organic' },
        { userId: 'u_reader_7', targetId: 'poi_harbor_noodle', commentId: 'c_poi_wait_20', pos: 1, imp: 'imp_007', ch: 'paid' },
    ];
    for (const row of impressions) {
        engine.store.recordInteractionEvent({
            userId: row.userId,
            targetType: 'place',
            targetId: row.targetId,
            commentId: row.commentId,
            eventType: 'impression',
            impressionId: row.imp,
            position: row.pos,
            sortMode: 'evidence',
            channel: row.ch,
            objectVersion: 1,
            occurredAt: '2026-12-12T10:00:00Z',
        });
    }
    engine.toggleReaction({
        userId: 'u_reader_1',
        targetType: 'thread',
        targetId: 'c_poi_wait_20',
        reactionType: 'helpful',
        active: true,
        idempotencyKey: 'seed-react-1',
        impressionId: 'imp_001',
        position: 1,
        channel: 'organic',
        occurredAt: '2026-12-12T10:01:00Z',
    });
    engine.toggleReaction({
        userId: 'u_reader_2',
        targetType: 'thread',
        targetId: 'c_poi_wait_20',
        reactionType: 'save',
        active: true,
        idempotencyKey: 'seed-react-2',
        impressionId: 'imp_002',
        position: 1,
        channel: 'organic',
        occurredAt: '2026-12-12T10:02:00Z',
    });
    engine.toggleReaction({
        userId: 'u_parent_alex',
        targetType: 'thread',
        targetId: 'c_poi_wait_20',
        reactionType: 'resolved_mark',
        active: true,
        idempotencyKey: 'seed-react-3',
        impressionId: 'imp_005',
        position: 1,
        channel: 'organic',
        occurredAt: '2026-12-12T10:03:00Z',
    });
    engine.toggleReaction({
        userId: 'u_reader_3',
        targetType: 'thread',
        targetId: 'c_poi_en_stroller',
        reactionType: 'helpful',
        active: true,
        idempotencyKey: 'seed-react-4',
        impressionId: 'imp_003',
        position: 2,
        channel: 'organic',
        occurredAt: '2026-12-12T10:04:00Z',
    });
    engine.toggleReaction({
        userId: 'u_reader_4',
        targetType: 'thread',
        targetId: 'c_poi_neg_authentic',
        reactionType: 'helpful',
        active: true,
        idempotencyKey: 'seed-react-5',
        impressionId: 'imp_004',
        position: 3,
        channel: 'organic',
        occurredAt: '2026-12-12T10:05:00Z',
    });
    engine.toggleReaction({
        userId: 'u_reader_6',
        targetType: 'thread',
        targetId: 'c_oakwood_appealed',
        reactionType: 'resolved_mark',
        active: true,
        idempotencyKey: 'seed-react-6',
        impressionId: 'imp_006',
        position: 1,
        channel: 'organic',
        occurredAt: '2026-12-12T10:06:00Z',
    });
    engine.propagator.flushAll();
    return engine;
}
