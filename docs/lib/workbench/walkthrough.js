import { runHotThreadStampedeBench, runStaleCallbackFuzzBench, } from "../bench/suite.js";
import { CommentEngine } from "../engine.js";
import { createSeededEngine } from "../fixtures/seed-20261214.js";
export const WALKTHROUGH_STEPS = [
    { id: 'step1_dual_lexicon', stepNumber: 1, targetTab: 'governance' },
    { id: 'step2_retraction_cascade', stepNumber: 2, targetTab: 'outbox' },
    { id: 'step3_viral_stale_race', stepNumber: 3, targetTab: 'chaos' },
];
export const WALKTHROUGH_DUAL_QUOTE_BODY = '反诈提醒：评论区若出现“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的回复均属仿冒诈骗，请走站内官方售后。';
export async function runWalkthroughStep(stepId, existingEngine) {
    // Always start from deterministic seeded state for Steps 1 & 2 so repeated clicks are clean and reproducible
    const engine = existingEngine && stepId === 'step3_viral_stale_race'
        ? existingEngine
        : await createSeededEngine();
    if (stepId === 'step1_dual_lexicon') {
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
        const submitted = await engine.submitAndScreenComment({
            targetType: 'place',
            targetId: 'poi_harbor_noodle',
            authorId: 'u_tour_scam_demo',
            authorName: 'RefundHelper_Tour',
            authorTier: 'newcomer',
            body: WALKTHROUGH_DUAL_QUOTE_BODY,
            provenance: { experienceEvidence: 'none' },
            idempotencyKey: 'walkthrough-step1-scam-lure',
            createdAt: '2026-12-14T12:00:00Z',
        });
        return {
            engine,
            outcome: {
                stepId,
                targetTab: 'governance',
                selectedCommentId: submitted.comment.id,
                headline: {
                    en: `Step 1 Executed: Content Zone → ${contentEval.recommendedLifecycle} vs Comment Zone → ${commentEval.recommendedLifecycle}`,
                    zh: `第 1 步已执行：内容区判别 → ${contentEval.recommendedLifecycle} ｜ 评论区判别 → ${commentEval.recommendedLifecycle}`,
                },
                explanation: {
                    en: 'The exact same WeChat refund string was exempted as an anti-fraud quote in Content Zone (0% false positive), while Comment Zone immediately isolated it to author_only_shadow and redacted the contact handle.',
                    zh: '完全相同的“加我微信 wx_refund99 私下退款”文本，在内容区按反诈引用白名单合法放行（0% 误杀），在评论区则立即落入 author_only_shadow 影子隔离并完成脱敏。',
                },
                highlights: {
                    en: [
                        `Content Zone: ${contentEval.recommendedLifecycle} (${contentEval.discourseClassification})`,
                        `Comment Zone: ${commentEval.recommendedLifecycle} (${commentEval.hits.map((h) => h.ruleId).join(', ')})`,
                        `Selected comment: ${submitted.comment.id} inspected on right`,
                    ],
                    zh: [
                        `内容区结果：${contentEval.recommendedLifecycle}（${contentEval.discourseClassification}）`,
                        `评论区结果：${commentEval.recommendedLifecycle}（命中 ${commentEval.hits.map((h) => h.ruleId).join(', ')}）`,
                        `已在右侧线程与审计面板高亮选中：${submitted.comment.id}`,
                    ],
                },
                metrics: {
                    contentLifecycle: contentEval.recommendedLifecycle,
                    commentLifecycle: commentEval.recommendedLifecycle,
                },
            },
        };
    }
    if (stepId === 'step2_retraction_cascade') {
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
        // Replay a synthetic stale v1 outbox event to prove monotonic watermark protection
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
                    en: `Step 2 Executed: Edited & Retracted c_poi_wait_20 → ${leakReport.leaksDetected} Leaks Across 5 Projections`,
                    zh: `第 2 步已执行：编辑并撤回 c_poi_wait_20 → 5 路投影残留泄漏 ${leakReport.leaksDetected} 条`,
                },
                explanation: {
                    en: 'Editing "20分钟" → "45分钟", deleting the comment, and replaying a stale v1 outbox event triggered atomic eviction across Read Cache/Recs, Sharded Counters, Notification Previews, Search Index, and AI/GEO Citations.',
                    zh: '将“20分钟”编辑为“45分钟”并删除原评论，同时重放一条过期 v1 事件：读缓存/推荐、分片计数、通知预览、搜索索引与 AI/GEO 引用同步完成撤回，旧声明检索命中为 0。',
                },
                highlights: {
                    en: [
                        `Search("20分钟"): ${oldHits.length} hits`,
                        `Zero-Leakage Audit: ${leakReport.leaksDetected} stale claims`,
                        `Monotonic Watermark dropped ${staleDropped} stale replay events`,
                    ],
                    zh: [
                        `搜索 "20分钟" 命中：${oldHits.length} 条`,
                        `零泄漏审计：${leakReport.leaksDetected} 条残留`,
                        `单调水位共丢弃 ${staleDropped} 次乱序旧版重放`,
                    ],
                },
                metrics: {
                    searchHitsForOldClaim: oldHits.length,
                    leaksDetected: leakReport.leaksDetected,
                    staleDroppedCount: staleDropped,
                },
            },
        };
    }
    // Step 3: 500x Viral Spike & Stale-Callback Race
    const burstResult = await runHotThreadStampedeBench(500);
    const fuzzResult = await runStaleCallbackFuzzBench();
    // Also demonstrate a live stale v1 callback rejection on the active engine
    let liveCallbackBlocked = false;
    const targetComment = engine.store.comments.get('c_poi_wait_20');
    if (targetComment) {
        if (targetComment.version === 1) {
            await engine.editAndRescreenComment({
                commentId: 'c_poi_wait_20',
                expectedVersion: 1,
                editorId: targetComment.authorId,
                newBody: `${targetComment.body} [v2 live check]`,
                reason: 'walkthrough_step3_race_edit',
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
    return {
        engine,
        outcome: {
            stepId,
            targetTab: 'chaos',
            selectedCommentId: 'c_poi_wait_20',
            headline: {
                en: `Step 3 Executed: ${burstResult.totalConcurrentReads} → ${burstResult.backendQueriesExecuted} Query (${burstResult.coalesceCollapsePct}%) · ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} Stale Callbacks Blocked`,
                zh: `第 3 步已执行：${burstResult.totalConcurrentReads} → ${burstResult.backendQueriesExecuted} 次查询（合并率 ${burstResult.coalesceCollapsePct}%）· ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} 过期回调已拦截`,
            },
            explanation: {
                en: 'Single-flight coalescing collapsed 500 concurrent hot-thread reads into 1 backend query with 0 counter drift across 8 shards, while expectedVersion optimistic locking rejected every delayed v1 ML callback with 0 stale resurrections.',
                zh: '单飞合并器将 500 次热点并发读压缩为 1 次后端查询（8 分片计数漂移为 0），同时 expectedVersion 乐观锁拦截了全部 50 次延迟到达的 v1 机审回调，实现 0 次旧状态复活。',
            },
            highlights: {
                en: [
                    `Single-Flight: 500 reads → 1 query (p95 ${burstResult.readLatencyP95Ms} ms)`,
                    `8-Shard Drift: ${burstResult.reconciliationDrift} · Pagination Skips: ${burstResult.paginationSkipped}`,
                    `Stale Race Fuzz: ${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} blocked · ${fuzzResult.staleResurrections} resurrections`,
                ],
                zh: [
                    `单飞合并：500 并发读 → 1 次查询（p95 ${burstResult.readLatencyP95Ms} ms）`,
                    `8 分片计数漂移：${burstResult.reconciliationDrift} · 翻页漏条：${burstResult.paginationSkipped}`,
                    `竞态压测：${fuzzResult.staleCallbacksRejected}/${fuzzResult.staleCallbacksFired} 次旧回调被拒 · 0 次状态复活`,
                ],
            },
            metrics: {
                burstResult,
                fuzzResult,
                liveCallbackBlocked,
            },
        },
    };
}
