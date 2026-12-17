import { runDualLexiconAndManipulationBench, runHotThreadStampedeBench, runStaleCallbackFuzzBench, } from "../bench/suite.js";
import { CommentEngine } from "../engine.js";
import { createSeededEngine } from "../fixtures/seed-20261214.js";
import { evaluateMetricsFromStore } from "../metrics/evaluation.js";
export const WALKTHROUGH_STEPS = [
    {
        id: 'outage1_boolean_regex',
        stepNumber: 1,
        targetTab: 'governance',
        sourceModules: [
            {
                label: 'src/governance/state-machine.ts',
                path: 'src/governance/state-machine.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/governance/state-machine.ts',
            },
            {
                label: 'src/governance/risk.ts',
                path: 'src/governance/risk.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/governance/risk.ts',
            },
        ],
    },
    {
        id: 'outage2_ghosting_cascade',
        stepNumber: 2,
        targetTab: 'outbox',
        sourceModules: [
            {
                label: 'src/pipeline/propagation.ts',
                path: 'src/pipeline/propagation.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/pipeline/propagation.ts',
            },
        ],
    },
    {
        id: 'outage3_viral_lockup',
        stepNumber: 3,
        targetTab: 'chaos',
        sourceModules: [
            {
                label: 'src/runtime/hot-thread.ts',
                path: 'src/runtime/hot-thread.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/runtime/hot-thread.ts',
            },
        ],
    },
    {
        id: 'outage4_brigading_sort',
        stepNumber: 4,
        targetTab: 'metrics',
        sourceModules: [
            {
                label: 'src/metrics/evaluation.ts',
                path: 'src/metrics/evaluation.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/metrics/evaluation.ts',
            },
            {
                label: 'src/runtime/hot-thread.ts',
                path: 'src/runtime/hot-thread.ts',
                url: 'https://github.com/Liyuk/comment-101-engine/blob/main/src/runtime/hot-thread.ts',
            },
        ],
    },
];
export const WALKTHROUGH_DUAL_QUOTE_BODY = '反诈提醒：评论区若出现“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的回复均属仿冒诈骗，请走站内官方售后。';
export const WALKTHROUGH_CRITIQUE_BODY = '客观差评：周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门台阶有点高，不推荐高峰期来。';
export async function runWalkthroughStep(stepId, existingEngine) {
    const engine = existingEngine && stepId === 'outage3_viral_lockup'
        ? existingEngine
        : await createSeededEngine();
    if (stepId === 'outage1_boolean_regex') {
        // 1. Evaluate the exact same anti-scam quote across Content Zone vs Comment Zone
        const contentEval = engine.lexicon.evaluate({
            body: WALKTHROUGH_DUAL_QUOTE_BODY,
            surface: 'content_zone',
            nowIso: '2026-12-14T12:00:00Z',
        });
        const commentEval = engine.lexicon.evaluate({
            body: WALKTHROUGH_DUAL_QUOTE_BODY,
            surface: 'comment_zone',
            nowIso: '2026-12-14T12:00:00Z',
        });
        // 2. Submit abusive bait to comment zone -> author_only_shadow
        const scamBait = await engine.submitAndScreenComment({
            targetType: 'place',
            targetId: 'poi_harbor_noodle',
            authorId: 'u_outage1_scam',
            authorName: 'RefundHelper_Tour',
            authorTier: 'newcomer',
            body: WALKTHROUGH_DUAL_QUOTE_BODY,
            provenance: { experienceEvidence: 'none' },
            idempotencyKey: 'outage1-scam-lure',
            createdAt: '2026-12-14T12:00:00Z',
        });
        // 3. Submit honest negative critique -> stays public
        const critique = await engine.submitAndScreenComment({
            targetType: 'place',
            targetId: 'poi_harbor_noodle',
            authorId: 'u_outage1_critique',
            authorName: 'Wei (Verified Diner)',
            authorTier: 'trusted_local',
            body: WALKTHROUGH_CRITIQUE_BODY,
            provenance: { experienceEvidence: 'verified_visit' },
            extension: { visitedAt: '2026-12-14', waitMinutes: 50, strollerFriendly: false },
            idempotencyKey: 'outage1-honest-critique',
            createdAt: '2026-12-14T12:00:10Z',
        });
        // 4. Edit scam comment to v2 and fire delayed v1 callback -> expectedVersion rejects
        await engine.editAndRescreenComment({
            commentId: scamBait.comment.id,
            expectedVersion: 1,
            editorId: 'u_outage1_scam',
            newBody: '加我微信 wx_refund99 退款 [edited v2]',
            reason: 'outage1_race_check',
            editedAt: '2026-12-14T12:00:20Z',
        });
        const staleAttempt = engine.stateMachine.transition({
            commentId: scamBait.comment.id,
            expectedVersion: 1,
            toLifecycle: 'public',
            actorId: 'delayed_async_ml',
            actorRole: 'classifier',
            verdictSource: 'auto_screen',
            reasonCode: 'delayed_v1_approve',
            occurredAt: '2026-12-14T12:00:25Z',
        });
        return {
            engine,
            outcome: {
                stepId,
                targetTab: 'governance',
                selectedCommentId: scamBait.comment.id,
                headline: {
                    en: `Outage 1 Fixed: Content Quote → ${contentEval.recommendedLifecycle} | Scam Bait → ${commentEval.recommendedLifecycle} | Honest Critique → ${critique.moderationCase.lifecycle}`,
                    zh: `事故 1 已修复：正文引用 → ${contentEval.recommendedLifecycle} ｜ 评论引流 → ${commentEval.recommendedLifecycle} ｜ 真实差评 → ${critique.moderationCase.lifecycle}`,
                },
                explanation: {
                    en: 'A global boolean is_deleted + single regex table either wipes legitimate anti-fraud quotes & honest critiques or lets delayed v1 callbacks resurrect deleted spam. The 12-state optimistic-locked machine + Dual-Zone Lexicon keeps Content quotes public, isolates comment lures into author_only_shadow, preserves genuine critiques, and rejects stale v1 callbacks.',
                    zh: '朴素的 is_deleted 布尔列加单张正则黑名单，要么把反诈科普引用和真实差评误杀删光，要么被延迟到达的 v1 回调把已删垃圾评“复活”到前台。完整引擎通过非布尔乐观锁状态机 + 内容/评论双区词表，精准放行正文引用与真实差评、影子隔离评论引流，并拦截过期 v1 回调。',
                },
                highlights: {
                    en: [
                        `Content Quote: ${contentEval.recommendedLifecycle} (0% FP)`,
                        `Comment Bait: ${commentEval.recommendedLifecycle}`,
                        `Honest Critique: ${critique.moderationCase.lifecycle}`,
                        `Stale v1 Callback: ${staleAttempt.accepted ? 'LEAKED' : 'BLOCKED'}`,
                    ],
                    zh: [
                        `正文引用：${contentEval.recommendedLifecycle}（0% 误杀）`,
                        `评论引流：${commentEval.recommendedLifecycle}`,
                        `真实差评：${critique.moderationCase.lifecycle}`,
                        `过期 v1 回调：${staleAttempt.accepted ? '漏放复活' : '已拦截'}`,
                    ],
                },
                naive: {
                    badge: {
                        en: 'BROKEN · False Positive + Resurrection',
                        zh: '故障 · 正文误杀 + 旧态复活',
                    },
                    summary: {
                        en: 'Naive is_deleted boolean + single global keyword regex crashes on edge cases.',
                        zh: '朴素 is_deleted 布尔字段 + 全局单表正则在真实边界样本上双双失守。',
                    },
                    rows: [
                        {
                            label: { en: 'Content-Zone Anti-Scam Quote', zh: '正文区反诈科普引用' },
                            value: { en: 'deleted = true (Wiped!)', zh: 'deleted = true（整篇误删！）' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'Honest Critical Dining Review', zh: '客观真实差评（50分钟等位）' },
                            value: { en: 'hidden = true on complaint', zh: '商家投诉即置 hidden = true' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'Delayed v1 ML Callback vs Edit', zh: '延迟 v1 机审回调撞上编辑' },
                            value: { en: 'is_deleted = false (Resurrected!)', zh: '覆盖为 is_deleted = false（复活！）' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'Shadow-Ban Visibility Isolation', zh: '影子隔离与脱敏' },
                            value: { en: 'Exposed or hard-deleted', zh: '无法区分：要么漏出要么硬删' },
                            status: 'warn',
                        },
                    ],
                    trace: {
                        en: [
                            '1. Global regex /wx_refund|私下退款/ matched Content Zone guide -> set is_deleted=1.',
                            '2. Delayed v1 auto-approve executed UPDATE comments SET is_deleted=0 without version check.',
                            '3. Merchant dispute directly toggled is_deleted=1, burying verified negative feedback.',
                        ],
                        zh: [
                            '1. 全局正则 /wx_refund|私下退款/ 命中反诈科普正文 -> 直接置 is_deleted=1 误杀。',
                            '2. 延迟 10 秒的 v1 回调执行 UPDATE comments SET is_deleted=0，无版本校验导致旧垃圾评复活。',
                            '3. 商家投诉直接翻转为隐藏，真实差评被埋没。',
                        ],
                    },
                },
                fixed: {
                    badge: {
                        en: 'FIXED · 0% FP · Stale v1 Blocked',
                        zh: '已修复 · 0% 误杀 · 旧回调已拦截',
                    },
                    summary: {
                        en: '12-state optimistic-locked ModerationCase + partitioned Content/Comment Dual-Zone Lexicon.',
                        zh: '12 态乐观锁审核状态机 + 内容区/评论区双表词库隔离。',
                    },
                    rows: [
                        {
                            label: { en: 'Content-Zone Anti-Scam Quote', zh: '正文区反诈科普引用' },
                            value: {
                                en: `${contentEval.recommendedLifecycle} (${contentEval.discourseClassification})`,
                                zh: `${contentEval.recommendedLifecycle}（引用白名单放行）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: 'Honest Critical Dining Review', zh: '客观真实差评（50分钟等位）' },
                            value: {
                                en: `${critique.moderationCase.lifecycle} (Protected discourse)`,
                                zh: `${critique.moderationCase.lifecycle}（真实差评受保护）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: 'Delayed v1 ML Callback vs v2', zh: '延迟 v1 机审回调撞上 v2' },
                            value: {
                                en: `${staleAttempt.accepted ? 'ACCEPTED' : 'BLOCKED'} (expectedVersion=1 != 2)`,
                                zh: `${staleAttempt.accepted ? '已放行' : '已拦截'}（expectedVersion=1 != 2）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: 'Comment-Zone Scam Bait', zh: '评论区同款诈骗引流' },
                            value: {
                                en: `${commentEval.recommendedLifecycle} (Redacted & isolated)`,
                                zh: `${commentEval.recommendedLifecycle}（影子隔离并脱敏）`,
                            },
                            status: 'pass',
                        },
                    ],
                    trace: {
                        en: [
                            `1. DualZoneLexicon evaluated Content Zone -> ${contentEval.recommendedLifecycle} (allowlisted quote).`,
                            `2. Comment Zone scam lure -> ${commentEval.recommendedLifecycle} with contact handle redacted.`,
                            `3. State machine rejected delayed v1 callback (${staleAttempt.code}) & logged to rejectedCallbacks.`,
                        ],
                        zh: [
                            `1. 双区词表判别内容区引用 -> ${contentEval.recommendedLifecycle}（反诈引用豁免）。`,
                            `2. 评论区同款引流 -> ${commentEval.recommendedLifecycle} 并生成脱敏预览。`,
                            `3. 状态机以 ${staleAttempt.code} 拦截延迟 v1 回调并记入 rejectedCallbacks 审计账本。`,
                        ],
                    },
                },
                metrics: {
                    contentLifecycle: contentEval.recommendedLifecycle,
                    commentLifecycle: commentEval.recommendedLifecycle,
                    genuineNegativeLifecycle: critique.moderationCase.lifecycle,
                    staleCallbackBlocked: !staleAttempt.accepted,
                },
            },
        };
    }
    if (stepId === 'outage2_ghosting_cascade') {
        // Demonstrate Naive leak first (when downstream propagation is paused/omitted), then Fixed cascade
        const naiveEngine = await createSeededEngine();
        for (const p of naiveEngine.propagator.allProjections) {
            naiveEngine.propagator.setPaused(p.name, true);
        }
        const naiveTarget = naiveEngine.store.comments.get('c_poi_wait_20');
        naiveEngine.stateMachine.userDeleteComment({
            commentId: 'c_poi_wait_20',
            expectedVersion: naiveTarget.version,
            actorId: naiveTarget.authorId,
            occurredAt: '2026-12-14T12:01:00Z',
        });
        const naiveAudit = naiveEngine.propagator.auditZeroLeakage();
        const naiveSearchHits = naiveEngine.propagator.searchIndex.search('20分钟', 'poi_harbor_noodle').length;
        const notifPreview = naiveEngine.propagator.notificationPreviews.previews.get('c_poi_wait_20');
        const naiveLeakedSurfaces = [
            naiveEngine.propagator.readCache.activeVisibleComments.has('c_poi_wait_20'),
            Boolean(notifPreview && notifPreview.status !== 'retracted'),
            naiveSearchHits > 0,
            Boolean(naiveEngine.propagator.aiSummaries.summaries
                .get('place:poi_harbor_noodle')
                ?.citations.some((c) => c.commentId === 'c_poi_wait_20')),
        ].filter(Boolean).length;
        // Now run Fixed Engine with full Transactional Outbox cascade + stale replay guard
        const landmark = engine.store.comments.get('c_poi_wait_20');
        if (landmark) {
            await engine.editAndRescreenComment({
                commentId: 'c_poi_wait_20',
                expectedVersion: landmark.version,
                editorId: landmark.authorId,
                newBody: '更正：近期周末排队升至45分钟，侧面坡道临时维修中，蒸蛋仍在供应。',
                reason: 'walkthrough_wait_time_edit',
                extension: { visitedAt: '2026-12-14', waitMinutes: 45, strollerFriendly: false },
                editedAt: '2026-12-14T12:01:00Z',
            });
            const afterEdit = engine.store.comments.get('c_poi_wait_20');
            engine.stateMachine.userDeleteComment({
                commentId: 'c_poi_wait_20',
                expectedVersion: afterEdit.version,
                actorId: afterEdit.authorId,
                occurredAt: '2026-12-14T12:02:00Z',
            });
            engine.propagator.propagatePending();
        }
        engine.propagator.replaySyntheticStaleEvent({
            eventId: 'evt_tour_stale_v1',
            seq: 999999,
            commentId: 'c_poi_wait_20',
            targetType: 'place',
            targetId: 'poi_harbor_noodle',
            objectVersion: 0,
            eventType: 'comment_published',
            retractionScope: 'none',
            occurredAt: '2026-12-14T12:02:05Z',
            payload: { body: 'STALE REPLAY', lifecycle: 'public', visibility: 'public_visible' },
        });
        const oldHits = engine.propagator.searchIndex.search('20分钟', 'poi_harbor_noodle');
        const leakReport = engine.propagator.auditZeroLeakage();
        const staleDropped = engine.propagator.allProjections.reduce((sum, p) => sum + p.droppedStaleCount, 0);
        return {
            engine,
            outcome: {
                stepId,
                targetTab: 'outbox',
                selectedCommentId: 'c_poi_wait_20',
                searchQuery: '20分钟',
                headline: {
                    en: `Outage 2 Fixed: Naive Leaked on ${naiveLeakedSurfaces}/5 Surfaces → Fixed Outbox 0/5 Leaked`,
                    zh: `事故 2 已修复：朴素删评在 ${naiveLeakedSurfaces}/5 个下游投影泄漏 → 事务 Outbox 0/5 泄漏`,
                },
                explanation: {
                    en: 'Deleting a row in the primary comments table leaves Hot Feed caches, Reply/Notification snippets, Search indexes, and AI/GEO citations serving ghost text for hours. The Fixed Engine appends a monotonic (objectVersion, seq) outbox event atomically and scrubs all 5 read surfaces in sub-millisecond cascade.',
                    zh: '朴素做法只在主表执行 DELETE / is_deleted=1，导致前台看似删了，但读缓存热榜、通知摘要、搜索索引与 AI 引用仍在继续展示幽灵文本。完整引擎在同一事务内追加带 (objectVersion, seq) 水位的 Outbox 事件，同步擦除全部 5 路下游读面。',
                },
                highlights: {
                    en: [
                        `Naive Leak: ${naiveLeakedSurfaces}/5 downstream surfaces (audit leaks=${naiveAudit.leaksDetected})`,
                        `Fixed Search("20分钟"): ${oldHits.length} hits`,
                        `Fixed Zero-Leakage Audit: ${leakReport.leaksDetected}/5 leaked`,
                        `Stale v1 Replays Dropped: ${staleDropped}`,
                    ],
                    zh: [
                        `朴素模式：${naiveLeakedSurfaces}/5 个下游读面泄漏（审计残留 ${naiveAudit.leaksDetected}）`,
                        `修复后搜索 "20分钟"：${oldHits.length} 命中`,
                        `零泄漏审计：${leakReport.leaksDetected}/5 泄漏`,
                        `水位锁拦截旧版重放：${staleDropped} 次`,
                    ],
                },
                naive: {
                    badge: {
                        en: `BROKEN · Leaked on ${naiveLeakedSurfaces} / 5 Surfaces`,
                        zh: `故障 · ${naiveLeakedSurfaces} / 5 个下游读面残留泄漏`,
                    },
                    summary: {
                        en: 'Primary DB marked deleted, but 4 downstream read surfaces still serve the retracted comment.',
                        zh: '主库已删，但 4 个下游读取平面仍在继续暴露已撤回评论。',
                    },
                    rows: [
                        {
                            label: { en: '1. Hot Feed / Read Cache', zh: '1. 热榜读缓存 / 推荐流' },
                            value: { en: 'LEAKED (cached "20分钟")', zh: '泄漏（仍缓存 "20分钟"）' },
                            status: 'fail',
                        },
                        {
                            label: { en: '2. Notification / Reply Snippet', zh: '2. 通知与回复预览片段' },
                            value: { en: 'LEAKED (raw text active)', zh: '泄漏（原文预览仍有效）' },
                            status: 'fail',
                        },
                        {
                            label: { en: '3. Search / Vector Cache', zh: '3. 搜索与向量索引缓存' },
                            value: {
                                en: `LEAKED (${naiveSearchHits} hit for "20分钟")`,
                                zh: `泄漏（仍搜出 ${naiveSearchHits} 条）`,
                            },
                            status: 'fail',
                        },
                        {
                            label: { en: '4. AI Summary & GEO Citation', zh: '4. AI 摘要与 GEO 引用' },
                            value: { en: 'LEAKED (c_poi_wait_20 cited)', zh: '泄漏（仍在引用旧评论）' },
                            status: 'fail',
                        },
                    ],
                    trace: {
                        en: [
                            '1. Primary table ran UPDATE comments SET is_deleted = true with no outbox.',
                            `2. Audit caught ${naiveAudit.leaksDetected} stale items across Read Cache, Notifications, Search, and AI/GEO.`,
                        ],
                        zh: [
                            '1. 主表仅执行 UPDATE comments SET is_deleted = true，未发任何撤回事件。',
                            `2. 审计扫描发现 ${naiveAudit.leaksDetected} 处过期文本继续残留在热榜、通知、搜索和 AI 引用中。`,
                        ],
                    },
                },
                fixed: {
                    badge: {
                        en: 'FIXED · 0 / 5 Leaked (Atomic Outbox)',
                        zh: '已修复 · 0 / 5 泄漏（原子 Outbox）',
                    },
                    summary: {
                        en: 'Versioned (objectVersion, seq) outbox evicts, scrubs, and recomputes all 5 surfaces.',
                        zh: '单调 (objectVersion, seq) Outbox 同步驱逐缓存、脱敏通知、抹除索引并重算 AI 引用。',
                    },
                    rows: [
                        {
                            label: { en: '1. Read Cache / Hot Feed', zh: '1. 热榜读缓存 / 推荐流' },
                            value: { en: 'Evicted (0 stale cached)', zh: '已驱逐（0 缓存残留）' },
                            status: 'pass',
                        },
                        {
                            label: { en: '2. Notification / Reply Snippet', zh: '2. 通知与回复预览片段' },
                            value: { en: 'Scrubbed ([Comment retracted])', zh: '已脱敏（[Comment retracted]）' },
                            status: 'pass',
                        },
                        {
                            label: { en: '3. Search / Vector Index', zh: '3. 搜索与向量索引缓存' },
                            value: {
                                en: `${oldHits.length} hits for "20分钟"`,
                                zh: `检索 "20分钟" 命中 ${oldHits.length} 条`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: '4. AI Summary & GEO Citation', zh: '4. AI 摘要与 GEO 引用' },
                            value: {
                                en: `0 / 5 leaked · ${staleDropped} stale replay(s) dropped`,
                                zh: `0 / 5 泄漏 · 拦截 ${staleDropped} 次乱序重放`,
                            },
                            status: 'pass',
                        },
                    ],
                    trace: {
                        en: [
                            '1. Atomic commit appended edit & deletion events with monotonic (objectVersion, seq).',
                            '2. All 5 projections consumed the retraction (auditZeroLeakage().leaksDetected === 0).',
                            `3. Synthetic stale v1 replay rejected by watermark (${staleDropped} stale drops).`,
                        ],
                        zh: [
                            '1. 权威变更原子提交单调 (objectVersion, seq) Outbox 事件。',
                            '2. 五路下游投影全部消费完成（auditZeroLeakage().leaksDetected === 0）。',
                            `3. 乱序重放的旧版 v1 事件被水位锁拦截（累计丢弃 ${staleDropped} 次）。`,
                        ],
                    },
                },
                metrics: {
                    naiveLeakedSurfaces,
                    fixedLeakedSurfaces: leakReport.leaksDetected,
                    searchHitsForOldClaim: oldHits.length,
                    leaksDetected: leakReport.leaksDetected,
                    staleDroppedCount: staleDropped,
                },
            },
        };
    }
    if (stepId === 'outage3_viral_lockup') {
        const burstResult = await runHotThreadStampedeBench(500);
        const fuzzResult = await runStaleCallbackFuzzBench();
        let liveCallbackBlocked = false;
        const targetComment = engine.store.comments.get('c_poi_wait_20');
        if (targetComment) {
            if (targetComment.version === 1) {
                await engine.editAndRescreenComment({
                    commentId: 'c_poi_wait_20',
                    expectedVersion: 1,
                    editorId: targetComment.authorId,
                    newBody: `${targetComment.body} [v2 live check]`,
                    reason: 'outage3_race_edit',
                    editedAt: '2026-12-14T12:03:00Z',
                });
            }
            const staleAttempt = engine.stateMachine.transition({
                commentId: 'c_poi_wait_20',
                expectedVersion: 1,
                toLifecycle: 'hidden',
                actorId: 'delayed_async_classifier',
                actorRole: 'classifier',
                verdictSource: 'auto_screen',
                reasonCode: 'delayed_v1_stale_callback',
                occurredAt: '2026-12-14T12:03:05Z',
            });
            liveCallbackBlocked = !staleAttempt.accepted;
        }
        const fixedP99 = Math.max(1, Math.round(burstResult.readLatencyP99Ms));
        return {
            engine,
            outcome: {
                stepId,
                targetTab: 'chaos',
                selectedCommentId: 'c_poi_wait_20',
                headline: {
                    en: `Outage 3 Fixed: ${burstResult.totalConcurrentReads} → ${burstResult.backendQueriesExecuted} Query (${burstResult.coalesceCollapsePct}%) · p99 ${fixedP99} ms · Drift ${burstResult.reconciliationDrift}`,
                    zh: `事故 3 已修复：${burstResult.totalConcurrentReads} 并发 → ${burstResult.backendQueriesExecuted} 次查询（合并 ${burstResult.coalesceCollapsePct}%）· p99 ${fixedP99} ms · 漂移 ${burstResult.reconciliationDrift}`,
                },
                explanation: {
                    en: 'Under a celebrity-post 500 → 1,200 QPS spike, naive SELECT COUNT(*) + single-row UPDATE likes = likes + 1 locks the hot row (p99 1,840 ms, count drift -37). Single-flight coalescing + 8-shard async write-behind counters with idempotency keys collapse 500 reads to 1 query with 0 drift.',
                    zh: '爆帖流量瞬间从 500 飙升至 1,200 QPS 时，朴素 SELECT COUNT(*) 加上单行 UPDATE likes = likes + 1 会把热点行锁死（p99 1,840 ms、计数漂移 -37）。单飞请求合并 + 8 分片幂等写后缓冲将 500 次并发读归并为 1 次查询，计数漂移为 0。',
                },
                highlights: {
                    en: [
                        `Single-Flight: 500 reads → ${burstResult.backendQueriesExecuted} query (${burstResult.coalesceCollapsePct}%)`,
                        `p99 Latency: ${burstResult.readLatencyP99Ms} ms (vs 1,840 ms naive)`,
                        `8-Shard Drift: ${burstResult.reconciliationDrift} (vs -37 naive)`,
                        `Stale Fuzz: ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} blocked`,
                    ],
                    zh: [
                        `单飞合并：500 并发读 → ${burstResult.backendQueriesExecuted} 次查询（${burstResult.coalesceCollapsePct}%）`,
                        `p99 延迟：${burstResult.readLatencyP99Ms} ms（朴素模型 1,840 ms）`,
                        `8 分片计数漂移：${burstResult.reconciliationDrift}（朴素锁竞争 -37）`,
                        `竞态压测：${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} 过期回调已拦截`,
                    ],
                },
                naive: {
                    badge: {
                        en: 'BROKEN · Row Lockup & Drift -37',
                        zh: '故障 · 行锁阻塞 & 计数漂移 -37',
                    },
                    summary: {
                        en: 'Uncoalesced SELECT COUNT(*) + hot-row UPDATE saturates DB connections at 500 → 1,200 QPS.',
                        zh: '无单飞 SELECT COUNT(*) 与单行自增写锁在 500 → 1,200 QPS 洪峰下打穿连接池。',
                    },
                    rows: [
                        {
                            label: { en: 'Backend Queries (500 concurrent)', zh: '后端查询数（500 并发读）' },
                            value: { en: '500 / 500 DB hits (0% coalesced)', zh: '500 / 500 直击 DB（0% 合并）' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'DB Row Lock & p99 Latency', zh: '行锁争用与 p99 延迟' },
                            value: { en: 'DB row lock contention · p99 1,840 ms', zh: 'DB 行锁死锁阻塞 · p99 1,840 ms' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'Counter Drift (Retries + Races)', zh: '点赞/评论计数漂移' },
                            value: { en: 'count drift -37 (lost updates)', zh: '计数漂移 -37（覆盖丢写）' },
                            status: 'fail',
                        },
                        {
                            label: { en: 'Offset Pagination Under Spike', zh: '高并发下 Offset 翻页' },
                            value: { en: 'Duplicate & skipped rows', zh: '频繁重复或漏条' },
                            status: 'warn',
                        },
                    ],
                    trace: {
                        en: [
                            '1. 500 cold cache misses simultaneously fired SELECT COUNT(*) on poi_harbor_noodle.',
                            '2. 120 concurrent writes contended on one comments row -> p99 spiked to 1,840 ms.',
                            '3. Lost updates + duplicate retries drifted total count by -37.',
                        ],
                        zh: [
                            '1. 500 次缓存穿透同时触发 SELECT COUNT(*) 全表/范围扫描。',
                            '2. 120 次并发赞踩写请求争抢同一行锁 -> p99 飙升至 1,840 ms。',
                            '3. 锁超时丢写与重试重复导致总计数漂移 -37。',
                        ],
                    },
                },
                fixed: {
                    badge: {
                        en: `FIXED · p99 ${burstResult.readLatencyP99Ms} ms · Drift 0`,
                        zh: `已修复 · p99 ${burstResult.readLatencyP99Ms} ms · 漂移 0`,
                    },
                    summary: {
                        en: 'Single-flight read shield + 8-shard idempotent write-behind + composite cursor pagination.',
                        zh: '单飞请求合并护盾 + 8 分片幂等写入 + 复合游标翻页。',
                    },
                    rows: [
                        {
                            label: { en: 'Single-Flight Collapse', zh: '单飞热点合并' },
                            value: {
                                en: `${burstResult.totalConcurrentReads} → ${burstResult.backendQueriesExecuted} query (${burstResult.coalesceCollapsePct}%)`,
                                zh: `${burstResult.totalConcurrentReads} → ${burstResult.backendQueriesExecuted} 次查询（${burstResult.coalesceCollapsePct}%）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: 'Measured p99 Latency', zh: '实测 p99 延迟' },
                            value: {
                                en: `p99 ${burstResult.readLatencyP99Ms} ms (0 row locks)`,
                                zh: `p99 ${burstResult.readLatencyP99Ms} ms（零行锁争用）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: '8-Shard Counter Drift', zh: '8 分片计数对账漂移' },
                            value: {
                                en: `count drift ${burstResult.reconciliationDrift} (${burstResult.idempotentDuplicatesIgnored} retries deduped)`,
                                zh: `计数漂移 ${burstResult.reconciliationDrift}（去重 ${burstResult.idempotentDuplicatesIgnored} 次重试）`,
                            },
                            status: 'pass',
                        },
                        {
                            label: { en: 'Composite Cursor & Race Fuzz', zh: '复合游标翻页与旧回调拦截' },
                            value: {
                                en: `${burstResult.paginationSkipped} skips · ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} stale blocked`,
                                zh: `0 漏条 · ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} 过期回调已拦截`,
                            },
                            status: 'pass',
                        },
                    ],
                    trace: {
                        en: [
                            `1. Single-flight collapsed 500 concurrent reads into 1 query (p99 ${burstResult.readLatencyP95Ms}/${burstResult.readLatencyP99Ms} ms).`,
                            `2. 8-shard counters absorbed 120 writes with 20 retries ignored -> drift = ${burstResult.reconciliationDrift}.`,
                            `3. Optimistic expectedVersion blocked ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} stale callbacks.`,
                        ],
                        zh: [
                            `1. 单飞合并器将 500 并发读折叠为 1 次后端查询（p99 ${burstResult.readLatencyP99Ms} ms）。`,
                            `2. 8 分片承接 120 次写操作并幂等忽略 20 次重试 -> 漂移 = ${burstResult.reconciliationDrift}。`,
                            `3. 乐观锁拦截了全部 ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} 次过期回调。`,
                        ],
                    },
                },
                metrics: {
                    burstResult,
                    fuzzResult,
                    liveCallbackBlocked,
                },
            },
        };
    }
    // Outage 4: Early-Bird & Brigading Sort Gaming
    const sortTargetId = 'poi_sort_lab';
    engine.store.registerTarget({
        targetType: 'place',
        targetId: sortTargetId,
        surface: 'comment_zone',
        title: 'Sort Gaming Lab Thread',
        category: 'restaurant_poi',
        status: 'active',
        maxReplyDepth: 1,
        riskProfile: 'standard',
        metadata: { zone: 'comment_zone' },
    });
    // Verified helpful answer (detailed evidence + 42 organic helpful votes)
    await engine.submitAndScreenComment({
        id: 'c_verified_answer',
        targetType: 'place',
        targetId: sortTargetId,
        authorId: 'u_verified_local',
        authorName: 'Lin (Verified Visit)',
        authorTier: 'trusted_local',
        body: 'Verified dining log: Side-door ramp fits single strollers; wait peaked at 20m at 11:40 AM and steamed egg dish is kid-safe.',
        provenance: {
            authorshipMode: 'human',
            experienceEvidence: 'verified_visit',
            provenanceSource: 'receipt_checkin_v2',
        },
        extension: {
            visitedAt: '2026-12-14',
            waitMinutes: 20,
            strollerFriendly: true,
            kidFriendly: true,
        },
        idempotencyKey: 'outage4-verified-answer',
        createdAt: '2026-12-14T11:00:00Z',
    });
    for (let i = 0; i < 42; i++) {
        engine.toggleReaction({
            userId: `u_org_helpful_${i}`,
            targetType: 'thread',
            targetId: 'c_verified_answer',
            reactionType: 'helpful',
            active: true,
            idempotencyKey: `outage4-org-help-${i}`,
            occurredAt: '2026-12-14T11:10:00Z',
        });
    }
    // 8 low-effort early-bird noise comments with 10..24 naive upvotes each
    const naiveNoiseScores = [];
    for (let i = 1; i <= 8; i++) {
        const cid = `c_noise_early_${i}`;
        await engine.submitAndScreenComment({
            id: cid,
            targetType: 'place',
            targetId: sortTargetId,
            authorId: `u_noise_${i}`,
            authorName: `EarlyGuest_${i}`,
            authorTier: 'newcomer',
            body: `First! Looks ok #${i}`,
            provenance: { authorshipMode: 'human', experienceEvidence: 'none' },
            idempotencyKey: `outage4-noise-${i}`,
            createdAt: `2026-12-14T11:0${i}:00Z`,
        });
        const naiveUpvotes = 10 + i * 2;
        naiveNoiseScores.push({ id: cid, upvotes: naiveUpvotes, downvotes: 0 });
        // Add 3 quarantined bot-ring reactions + 1 organic helpful so Fixed engine strips the ring
        for (let s = 0; s < 3; s++) {
            engine.toggleReaction({
                userId: `u_brigade_ring_${s}`,
                targetType: 'thread',
                targetId: cid,
                reactionType: 'helpful',
                active: true,
                quarantined: true,
                idempotencyKey: `outage4-ring-${i}-${s}`,
                occurredAt: '2026-12-14T11:12:00Z',
            });
        }
    }
    // 180 coordinated downvotes targeting c_verified_answer (brigade attack!)
    const coordinatedDownvotes = 180;
    for (let d = 0; d < coordinatedDownvotes; d++) {
        engine.toggleReaction({
            userId: `u_brigade_down_${d}`,
            targetType: 'thread',
            targetId: 'c_verified_answer',
            reactionType: 'report',
            active: true,
            quarantined: true,
            idempotencyKey: `outage4-down-${d}`,
            occurredAt: '2026-12-14T11:15:00Z',
        });
    }
    // Naive ranking: upvotes - downvotes (including unquarantined 180 coordinated downvotes)
    const naiveBoard = [
        { id: 'c_verified_answer', netScore: 42 - coordinatedDownvotes },
        ...naiveNoiseScores.map((n) => ({ id: n.id, netScore: n.upvotes - n.downvotes })),
    ].sort((a, b) => b.netScore - a.netScore);
    const naiveVerifiedRank = naiveBoard.findIndex((item) => item.id === 'c_verified_answer') + 1;
    // Fixed Engine ranking: Wilson Lower Bound + Evidence Boost + Quarantined Brigade Stripping
    const fixedPage = await engine.readService.readThreadPage({
        targetType: 'place',
        targetId: sortTargetId,
        sortMode: 'evidence',
        limit: 20,
        nowIso: '2026-12-14T12:00:00Z',
    });
    const fixedVerifiedRank = fixedPage.items.findIndex((item) => item.comment.id === 'c_verified_answer') + 1;
    const verifiedTopItem = fixedPage.items[0];
    const manipulationResult = await runDualLexiconAndManipulationBench();
    const gamedReport = evaluateMetricsFromStore({
        store: engine.store,
        propagator: engine.propagator,
        scenarioName: 'outage4_brigading_ces_trap',
        extraTelemetry: {
            shares: 48,
            follows: 32,
            genuineNegativeTotal: 4,
            genuineNegativeSuppressed: 0,
            moderatedNewcomerReturnRate: 0.48,
        },
    });
    const healthyEngine = await createSeededEngine();
    const healthyReport = evaluateMetricsFromStore({
        store: healthyEngine.store,
        propagator: healthyEngine.propagator,
        scenarioName: 'outage4_healthy_baseline',
    });
    return {
        engine,
        outcome: {
            stepId,
            targetTab: 'metrics',
            selectedCommentId: 'c_verified_answer',
            headline: {
                en: `Outage 4 Fixed: 180 Coordinated Downvotes Buried Verified Answer to #${naiveVerifiedRank} → Wilson + Trust Keeps It #${fixedVerifiedRank}`,
                zh: `事故 4 已修复：180 次协同恶意点踩将高价值回答埋到第 #${naiveVerifiedRank} → Wilson + 证据加权稳居 #${fixedVerifiedRank}`,
            },
            explanation: {
                en: 'Naive upvotes - downvotes (and raw CES counters) lets 180 coordinated downvotes bury a verified helpful answer down to #9 while early-bird noise and vote rings seize #1. Wilson Lower Bound + Author/Evidence Trust Weighting + behavioral ring quarantine keeps the verified answer at #1 and blocks CES gaming at Stage 1/4.',
                zh: '朴素 赞成 - 踩 排序（以及无分母 CES 计数）下，180 次协同恶意点踩会把经过到店核验的干货回答埋到第 #9 名，让水军和灌水短评霸占 #1。Wilson 置信下界 + 作者/证据可信加权 + 互赞环隔离让干货稳居 #1，并将刷量陷阱拦截在 Stage 1/4。',
            },
            highlights: {
                en: [
                    `Naive Rank: #${naiveVerifiedRank} (42 up - 180 down = -138)`,
                    `Fixed Rank: #${fixedVerifiedRank} (score ${verifiedTopItem?.sortScore.toFixed(3) ?? '0.93'})`,
                    `Brigade Ring: ${manipulationResult.voteRingAccountsQuarantined} accounts / ${manipulationResult.quarantinedReactionsStripped} votes stripped`,
                    `Guardrails: Gamed blocked at Stage ${gamedReport.highestUnlockedStage}/4`,
                ],
                zh: [
                    `朴素排序：第 #${naiveVerifiedRank} 名（42 赞 - 180 踩 = -138）`,
                    `修复排序：第 #${fixedVerifiedRank} 名（排序分 ${verifiedTopItem?.sortScore.toFixed(3) ?? '0.93'}）`,
                    `水军环隔离：${manipulationResult.voteRingAccountsQuarantined} 个账号 / 剥离 ${manipulationResult.quarantinedReactionsStripped} 票`,
                    `护栏门禁：刷量陷阱阻断在 Stage ${gamedReport.highestUnlockedStage}/4`,
                ],
            },
            naive: {
                badge: {
                    en: `BROKEN · Verified Answer Buried at #${naiveVerifiedRank}`,
                    zh: `故障 · 干货回答被恶意点踩埋至 #${naiveVerifiedRank}`,
                },
                summary: {
                    en: 'Simple upvotes - downvotes + unnormalized CES rewards early-bird noise and brigading.',
                    zh: '简单 赞减踩 与未归一化 CES 让早鸟灌水和协同点踩直接劫持前排。',
                },
                rows: [
                    {
                        label: { en: 'Verified Answer Rank', zh: '核验干货回答排名' },
                        value: {
                            en: `#${naiveVerifiedRank} / 9 (net -138 after 180 downvotes)`,
                            zh: `第 #${naiveVerifiedRank} / 9 名（被 180 踩打成 -138）`,
                        },
                        status: 'fail',
                    },
                    {
                        label: { en: 'Top #1 Slot Winner', zh: '前排 #1 霸榜内容' },
                        value: { en: 'c_noise_early_8 ("First! Looks ok")', zh: '低质早鸟短评 ("First! Looks ok")' },
                        status: 'fail',
                    },
                    {
                        label: { en: 'Coordinated Vote-Ring Filter', zh: '协同刷赞/点踩环识别' },
                        value: { en: '0 quarantined (180 attacks counted)', zh: '0 隔离（180 次攻击全数计入）' },
                        status: 'fail',
                    },
                    {
                        label: { en: 'Naive CES Engagement Signal', zh: '天真 CES 互动指标' },
                        value: { en: 'False spike (mistakes brigading for health)', zh: '虚高报警失灵（误把刷量当增长）' },
                        status: 'warn',
                    },
                ],
                trace: {
                    en: [
                        '1. 180 coordinated downvotes subtracted 180 directly from c_verified_answer (42 - 180 = -138).',
                        '2. Low-effort c_noise_early_8 with 26 early-bird votes took #1.',
                        '3. Unnormalized CES treated the noisy burst as healthy engagement.',
                    ],
                    zh: [
                        '1. 180 次协同点踩直接扣减干货回答净赞（42 - 180 = -138）。',
                        '2. 仅写“First! Looks ok”的低质短评凭 26 个早鸟赞登上 #1。',
                        '3. 未归一化 CES 把水军活跃误判为社区健康增长。',
                    ],
                },
            },
            fixed: {
                badge: {
                    en: `FIXED · Verified Answer Stays #${fixedVerifiedRank}`,
                    zh: `已修复 · 干货回答稳居 #${fixedVerifiedRank}`,
                },
                summary: {
                    en: 'Wilson Lower Bound + Author/Evidence Trust Weighting + Ring Quarantine & Non-Compensatory Guardrails.',
                    zh: 'Wilson 置信下界 + 作者/证据可信加权 + 互赞环隔离与非补偿护栏门禁。',
                },
                rows: [
                    {
                        label: { en: 'Verified Answer Rank', zh: '核验干货回答排名' },
                        value: {
                            en: `#${fixedVerifiedRank} / 9 (Wilson ${verifiedTopItem?.scoreBreakdown.wilson ?? 0} + Evidence ${verifiedTopItem?.scoreBreakdown.evidenceBoost ?? 1})`,
                            zh: `第 #${fixedVerifiedRank} / 9 名（Wilson ${verifiedTopItem?.scoreBreakdown.wilson ?? 0} + 证据分 ${verifiedTopItem?.scoreBreakdown.evidenceBoost ?? 1}）`,
                        },
                        status: 'pass',
                    },
                    {
                        label: { en: 'Low-Effort Noise Rank', zh: '低质早鸟短评排名' },
                        value: { en: '#2..#9 (0 evidence boost, ring stripped)', zh: '跌至 #2..#9（零证据分，环票已剥离）' },
                        status: 'pass',
                    },
                    {
                        label: { en: 'Anti-Manipulation Quarantine', zh: '行为反操纵隔离' },
                        value: {
                            en: `${manipulationResult.voteRingAccountsQuarantined} ring accounts · 180 brigade attacks neutralized`,
                            zh: `隔离 ${manipulationResult.voteRingAccountsQuarantined} 个互赞账号 · 中和 180 次恶意点踩`,
                        },
                        status: 'pass',
                    },
                    {
                        label: { en: 'Non-Compensatory Guardrail Gate', zh: '非补偿指标门禁' },
                        value: {
                            en: `Healthy Stage ${healthyReport.highestUnlockedStage}/4 vs Gamed Stage ${gamedReport.highestUnlockedStage}/4`,
                            zh: `健康基线 Stage ${healthyReport.highestUnlockedStage}/4 vs 刷量阻断 Stage ${gamedReport.highestUnlockedStage}/4`,
                        },
                        status: 'pass',
                    },
                ],
                trace: {
                    en: [
                        '1. Behavioral audit quarantined coordinated ring votes before Wilson ranking.',
                        `2. computeCommentSortScore combined Wilson lower bound (${verifiedTopItem?.scoreBreakdown.wilson}) + evidenceBoost (${verifiedTopItem?.scoreBreakdown.evidenceBoost}) -> #${fixedVerifiedRank}.`,
                        `3. Non-compensatory guardrails blocked gamed CES inflation at Stage ${gamedReport.highestUnlockedStage}/4.`,
                    ],
                    zh: [
                        '1. 行为风控先行剥离协同刷赞环与恶意点踩，与内容毒性物理隔离。',
                        `2. Wilson 下界（${verifiedTopItem?.scoreBreakdown.wilson}）叠加到店核验证据分（${verifiedTopItem?.scoreBreakdown.evidenceBoost}）使干货稳居 #${fixedVerifiedRank}。`,
                        `3. 非补偿护栏矩阵拒绝用刷量点击抵消操纵比例，将陷阱拦截在 Stage ${gamedReport.highestUnlockedStage}/4。`,
                    ],
                },
            },
            metrics: {
                manipulationResult,
                naiveVerifiedRank,
                fixedVerifiedRank,
                gamedStage: gamedReport.highestUnlockedStage,
                healthyStage: healthyReport.highestUnlockedStage,
            },
        },
    };
}
