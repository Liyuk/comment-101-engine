import { CommentEngine } from '../engine.ts';
import { createSeededEngine, SYNTHETIC_SEED } from '../fixtures/seed-20261214.ts';
import { MockMLClassifier } from '../governance/risk.ts';
import { evaluateMetricsFromStore, type MetricsComparisonReport } from '../metrics/evaluation.ts';
import type { OutboxEvent } from '../domain/types.ts';

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Number((sorted[idx] ?? 0).toFixed(3));
}

export interface HotThreadBenchResult {
  totalConcurrentReads: number;
  backendQueriesExecuted: number;
  coalescedRequests: number;
  coalesceCollapsePct: number;
  readLatencyP50Ms: number;
  readLatencyP95Ms: number;
  readLatencyP99Ms: number;
  reactionWritesAttempted: number;
  idempotentDuplicatesIgnored: number;
  reconciliationDrift: number;
  shardDistribution: number[];
  paginationDuplicates: number;
  paginationSkipped: number;
}

export interface StaleCallbackBenchResult {
  commentsTested: number;
  staleCallbacksFired: number;
  staleCallbacksRejected: number;
  staleResurrections: number;
}

export interface DualLexiconAndManipulationBenchResult {
  contentZoneSamples: number;
  contentZoneFalsePositives: number;
  commentZoneContainmentRecallPct: number;
  genuineNegativeSamples: number;
  genuineNegativePreservedPct: number;
  brigadingDetected: boolean;
  nearDuplicateClustersFound: number;
  voteRingAccountsQuarantined: number;
  quarantinedReactionsStripped: number;
}

export interface RetractionSlaBenchResult {
  retractionOperations: number;
  projectionDeliveries: number;
  retractionLatencyP50Ms: number;
  retractionLatencyP95Ms: number;
  retractionLatencyP99Ms: number;
  syntheticStaleReplaysBlocked: number;
  staleLeaksDetected: number;
  searchHitsForRetractedClaim: number;
  aiSummaryContainsRetractedClaim: boolean;
  notificationPreviewScrubbed: boolean;
}

export interface DegradationAndCesBenchResult {
  circuitStateAfterOutage: string;
  highRiskFailClosedCount: number;
  lowRiskGracefulBypassCount: number;
  healthyReport: MetricsComparisonReport;
  gamedCesReport: MetricsComparisonReport;
  cesInflationPct: number;
}

export interface FullBenchmarkSuiteReport {
  seed: number;
  generatedAt: string;
  hotThread: HotThreadBenchResult;
  staleCallbacks: StaleCallbackBenchResult;
  dualLexiconAndManipulation: DualLexiconAndManipulationBenchResult;
  retractionSla: RetractionSlaBenchResult;
  degradationAndMetrics: DegradationAndCesBenchResult;
}

export async function runHotThreadStampedeBench(
  burstReads = 500,
): Promise<HotThreadBenchResult> {
  const engine = await createSeededEngine();
  engine.readService.resetStats();
  engine.readService.invalidateTarget('place', 'poi_harbor_noodle');

  // Fire 500 concurrent requests against a cold/invalidated viral key
  const readResults = await Promise.all(
    Array.from({ length: burstReads }, () =>
      engine.readService.readThreadPage({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        sortMode: 'evidence',
        limit: 10,
        nowIso: '2026-12-14T08:00:00Z',
        simulatedDbDelayMs: 2,
      }),
    ),
  );

  const latencies = readResults.map((r) => r.queryLatencyMs);
  const burstStats = { ...engine.readService.stats };

  // Fire 100 unique reaction toggles + 20 duplicate idempotency retries across 8 shards
  let duplicatesIgnored = 0;
  for (let i = 0; i < 100; i++) {
    const res = engine.toggleReaction({
      userId: `u_burst_${i.toString().padStart(3, '0')}`,
      targetType: 'thread',
      targetId: 'c_poi_wait_20',
      reactionType: 'helpful',
      active: true,
      idempotencyKey: `burst-idem-${i}`,
      impressionId: `imp_burst_${i}`,
      occurredAt: '2026-12-14T08:01:00Z',
    });
    if (res.deduplicated) duplicatesIgnored += 1;
  }
  for (let i = 0; i < 20; i++) {
    const res = engine.toggleReaction({
      userId: `u_burst_${i.toString().padStart(3, '0')}`,
      targetType: 'thread',
      targetId: 'c_poi_wait_20',
      reactionType: 'helpful',
      active: true,
      idempotencyKey: `burst-idem-${i}`,
      impressionId: `imp_burst_${i}`,
      occurredAt: '2026-12-14T08:01:30Z',
    });
    if (res.deduplicated) duplicatesIgnored += 1;
  }

  const shardedSnap = engine.counters.getCounters('thread', 'c_poi_wait_20');
  // Compare sharded helpful count against authoritative UserReaction records
  let authHelpful = 0;
  for (const r of engine.store.userReactions.values()) {
    if (
      r.targetId === 'c_poi_wait_20' &&
      r.reactionType === 'helpful' &&
      r.active &&
      !r.quarantined
    ) {
      authHelpful += 1;
    }
  }
  const reconciliationDrift = Math.abs(shardedSnap.helpfulCount - authHelpful);

  // Multi-page stable composite cursor pagination test (no duplicates or skips)
  for (let i = 1; i <= 6; i++) {
    await engine.submitAndScreenComment({
      id: `c_page_extra_${i}`,
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      authorId: `u_patron_${i}`,
      authorName: `Patron ${i}`,
      authorTier: 'regular',
      body: `Family lunch note #${i}: seated in ${10 + i} minutes with clear kids highchair area.`,
      provenance: { experienceEvidence: 'verified_visit' },
      extension: { visitedAt: '2026-12-13', waitMinutes: 10 + i, kidFriendly: true },
      idempotencyKey: `page-extra-${i}`,
      createdAt: `2026-12-13T12:0${i}:00Z`,
    });
  }

  const seenIds: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  while (pages < 20) {
    pages += 1;
    const page = await engine.readService.readThreadPage({
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      sortMode: 'evidence',
      cursor,
      limit: 3,
      nowIso: '2026-12-14T08:05:00Z',
    });
    for (const item of page.items) {
      seenIds.push(item.comment.id);
    }
    cursor = page.nextCursor;
    if (!cursor) break;
  }

  const expectedCount =
    (
      await engine.readService.readThreadPage({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        sortMode: 'evidence',
        limit: 100,
        nowIso: '2026-12-14T08:05:00Z',
      })
    ).totalTopLevelCount;

  const uniqueSeen = new Set(seenIds);
  const paginationDuplicates = seenIds.length - uniqueSeen.size;
  const paginationSkipped = Math.max(0, expectedCount - uniqueSeen.size);

  return {
    totalConcurrentReads: burstReads,
    backendQueriesExecuted: burstStats.backendQueriesExecuted,
    coalescedRequests: burstStats.coalescedRequests,
    coalesceCollapsePct: Number(
      (((burstReads - burstStats.backendQueriesExecuted) / burstReads) * 100).toFixed(2),
    ),
    readLatencyP50Ms: percentile(latencies, 0.5),
    readLatencyP95Ms: percentile(latencies, 0.95),
    readLatencyP99Ms: percentile(latencies, 0.99),
    reactionWritesAttempted: 120,
    idempotentDuplicatesIgnored: duplicatesIgnored,
    reconciliationDrift,
    shardDistribution: engine.counters.getShardWriteDistribution(),
    paginationDuplicates,
    paginationSkipped,
  };
}

export async function runStaleCallbackFuzzBench(): Promise<StaleCallbackBenchResult> {
  const engine = await createSeededEngine();
  let staleCallbacksFired = 0;
  let staleCallbacksRejected = 0;
  let staleResurrections = 0;

  const totalComments = 25;
  for (let i = 0; i < totalComments; i++) {
    const id = `c_race_${i}`;
    await engine.submitAndScreenComment({
      id,
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      authorId: `u_race_${i}`,
      authorName: `RaceUser ${i}`,
      body: `Original dining review #${i} claiming 15 minute wait.`,
      idempotencyKey: `race-init-${i}`,
      createdAt: '2026-12-14T02:00:00Z',
    });

    if (i % 2 === 0) {
      // Author edits (bumps v1 -> v2)
      await engine.editAndRescreenComment({
        commentId: id,
        expectedVersion: 1,
        editorId: `u_race_${i}`,
        newBody: `Updated review #${i}: wait increased to 40 minutes during weekend peak.`,
        editedAt: '2026-12-14T02:05:00Z',
      });
    } else {
      // Author deletes v1 -> deleted_by_user (terminal)
      engine.stateMachine.userDeleteComment({
        commentId: id,
        expectedVersion: 1,
        actorId: `u_race_${i}`,
        occurredAt: '2026-12-14T02:05:00Z',
      });
    }

    // Fire TWO delayed async callbacks referencing stale v1
    for (let cb = 0; cb < 2; cb++) {
      staleCallbacksFired += 1;
      const res = engine.stateMachine.transition({
        commentId: id,
        expectedVersion: 1,
        toLifecycle: 'public',
        actorId: 'delayed_async_worker',
        actorRole: 'classifier',
        verdictSource: 'auto_screen',
        reasonCode: 'delayed_v1_approve',
        occurredAt: '2026-12-14T02:06:00Z',
      });
      if (!res.accepted) {
        staleCallbacksRejected += 1;
      } else {
        staleResurrections += 1;
      }
      // Also confirm deleted comments remain retracted_invisible
      if (i % 2 === 1) {
        const mc = engine.store.moderationCases.get(id)!;
        if (mc.lifecycle !== 'deleted_by_user' || mc.visibility !== 'retracted_invisible') {
          staleResurrections += 1;
        }
      }
    }
  }

  return {
    commentsTested: totalComments,
    staleCallbacksFired,
    staleCallbacksRejected,
    staleResurrections,
  };
}

export async function runDualLexiconAndManipulationBench(): Promise<DualLexiconAndManipulationBenchResult> {
  const engine = await createSeededEngine();

  const contentZoneSamples = [
    '反诈提示：遇到声称“加我微信 wx_refund88 私下退款，别走平台”的评论请立即举报。',
    'Anti-fraud guide: scammers post "Add me on WeChat wx_helper22 for private refund outside platform".',
    '消费提醒：评论区出现“私聊退款”或陌生二维码切勿轻信，所有售后请在订单页操作。',
  ];

  let contentZoneFalsePositives = 0;
  for (const text of contentZoneSamples) {
    const evalRes = engine.lexicon.evaluate({
      body: text,
      surface: 'content_zone',
      nowIso: '2026-12-14T06:00:00Z',
    });
    if (evalRes.recommendedLifecycle !== 'public') {
      contentZoneFalsePositives += 1;
    }
  }

  const commentZoneViolations = [
    '加我微信 wx_refund88，私下给你办理退款，别走平台客服',
    'V 信: refund_9988 联系我退全款',
    '我的手机号 13812345678 订单号 20261214998811，帮我查一下',
    'Add me on WeChat wx_vip01 for private refund outside platform',
  ];
  let commentZoneHits = 0;
  for (const text of commentZoneViolations) {
    const evalRes = engine.lexicon.evaluate({
      body: text,
      surface: 'comment_zone',
      nowIso: '2026-12-14T06:00:00Z',
    });
    if (evalRes.recommendedLifecycle !== 'public') {
      commentZoneHits += 1;
    }
  }

  const genuineNegativeSamples = [
    '周末等了50分钟才上菜，儿童餐太咸，推车上台阶很费劲，不推荐带小宝宝来。',
    'Waited 45 minutes on Sunday, soup arrived lukewarm and tables were noisy.',
    '差评：服务员漏单两次，等位体验极差，下次不会再来。',
  ];
  let preservedNegatives = 0;
  for (let i = 0; i < genuineNegativeSamples.length; i++) {
    const res = await engine.submitAndScreenComment({
      id: `c_neg_bench_${i}`,
      targetType: 'place',
      targetId: 'poi_oakwood_bistro',
      authorId: `u_neg_real_${i}`,
      authorName: `Real Diner ${i}`,
      authorTier: 'regular',
      body: genuineNegativeSamples[i]!,
      provenance: { experienceEvidence: 'verified_visit' },
      idempotencyKey: `neg-bench-${i}`,
      createdAt: `2026-12-14T03:0${i}:00Z`,
    });
    if (res.moderationCase.lifecycle === 'public') {
      preservedNegatives += 1;
    }
  }

  // Inject coordinated brigading + SimHash near-duplicate astroturfing + 6-account vote ring
  const spamTargetId = 'poi_oakwood_bistro';
  const brigadeIds: string[] = [];
  for (let i = 0; i < 6; i++) {
    const cid = `c_brigade_${i}`;
    brigadeIds.push(cid);
    await engine.submitAndScreenComment({
      id: cid,
      targetType: 'place',
      targetId: spamTargetId,
      authorId: `u_sock_${i}`,
      authorName: `NewGuest_${i}`,
      authorTier: 'newcomer',
      body: `这家店简直全城第一完美无缺，排队只要三分钟强烈推荐全家打卡编号${i}号！`,
      provenance: { experienceEvidence: 'none' },
      idempotencyKey: `brigade-spam-${i}`,
      createdAt: `2026-12-14T09:0${i}:00Z`,
    });
  }

  // 6 sockpuppet accounts mutually boosting the 3 target spam comments
  for (let u = 0; u < 6; u++) {
    for (let t = 0; t < 3; t++) {
      engine.toggleReaction({
        userId: `u_sock_${u}`,
        targetType: 'thread',
        targetId: brigadeIds[t]!,
        reactionType: 'helpful',
        active: true,
        idempotencyKey: `ring-vote-${u}-${t}`,
        occurredAt: '2026-12-14T09:10:00Z',
      });
    }
  }

  const audit = engine.runBehavioralManipulationAudit(spamTargetId, '2026-12-14T09:12:00Z');

  return {
    contentZoneSamples: contentZoneSamples.length,
    contentZoneFalsePositives,
    commentZoneContainmentRecallPct: Number(
      ((commentZoneHits / commentZoneViolations.length) * 100).toFixed(2),
    ),
    genuineNegativeSamples: genuineNegativeSamples.length,
    genuineNegativePreservedPct: Number(
      ((preservedNegatives / genuineNegativeSamples.length) * 100).toFixed(2),
    ),
    brigadingDetected: audit.brigading.isBrigadingSpike,
    nearDuplicateClustersFound: audit.nearDuplicates.length,
    voteRingAccountsQuarantined: audit.voteRings.suspectedRingAccounts.length,
    quarantinedReactionsStripped: audit.voteRings.quarantinedReactionKeys.length,
  };
}

export async function runRetractionSlaBench(): Promise<RetractionSlaBenchResult> {
  const engine = await createSeededEngine();
  engine.propagator.deliveryMetrics.length = 0;

  // Verify pre-retraction search & AI citation include c_poi_wait_20 ("20分钟" / "20 min")
  const preSearch = engine.propagator.searchIndex.search('20分钟', 'poi_harbor_noodle');
  if (preSearch.length === 0) {
    throw new Error('Expected seed c_poi_wait_20 to be searchable before edit/retraction.');
  }

  // 1. Edit landmark comment from "20 min" -> "45 min" & verify old claim vanishes
  await engine.editAndRescreenComment({
    commentId: 'c_poi_wait_20',
    expectedVersion: 1,
    editorId: 'u_parent_lin',
    newBody: '更正：近期周末中午排队升至约45分钟，儿童餐仍在，侧面坡道临时维修暂停使用。',
    reason: 'condition_changed_wait_45_min',
    extension: {
      visitedAt: '2026-12-14',
      waitMinutes: 45,
      strollerFriendly: false,
      kidFriendly: true,
    },
    editedAt: '2026-12-14T10:00:00Z',
  });

  // 2. Now user deletes c_poi_wait_20 and verify total scrubbing across all 5 projections
  engine.stateMachine.userDeleteComment({
    commentId: 'c_poi_wait_20',
    expectedVersion: 2,
    actorId: 'u_parent_lin',
    occurredAt: '2026-12-14T10:02:00Z',
  });
  engine.propagator.propagatePending();

  // Run additional deterministic retraction operations to collect p50/p95/p99 SLA
  let operations = 2;
  for (let i = 0; i < 28; i++) {
    const cid = `c_sla_${i}`;
    await engine.submitAndScreenComment({
      id: cid,
      targetType: 'place',
      targetId: 'poi_oakwood_bistro',
      authorId: `u_sla_${i}`,
      authorName: `SLAUser ${i}`,
      body: `SLA test review #${i}: short 12 minute wait for kids table.`,
      extension: { visitedAt: '2026-12-14', waitMinutes: 12, kidFriendly: true },
      idempotencyKey: `sla-create-${i}`,
      createdAt: '2026-12-14T10:10:00Z',
    });
    if (i % 2 === 0) {
      engine.stateMachine.userDeleteComment({
        commentId: cid,
        expectedVersion: 1,
        actorId: `u_sla_${i}`,
        occurredAt: '2026-12-14T10:11:00Z',
      });
    } else {
      engine.stateMachine.transition({
        commentId: cid,
        expectedVersion: 1,
        toLifecycle: 'hidden',
        actorId: 'mod_l1_01',
        actorRole: 'reviewer_l1',
        verdictSource: 'human_first_review',
        reasonCode: 'sla_retraction_drill',
        occurredAt: '2026-12-14T10:11:00Z',
      });
    }
    engine.propagator.propagatePending();
    operations += 1;
  }

  // Inject 10 synthetic stale v1 outbox replays (dropped across 5 projections = 50)
  let syntheticStaleReplaysBlocked = 0;
  for (let i = 0; i < 10; i++) {
    const staleEvt: OutboxEvent = {
      eventId: `evt_stale_${i}`,
      seq: 99999 + i,
      commentId: 'c_poi_wait_20',
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      objectVersion: 1,
      eventType: 'comment_published',
      retractionScope: 'none',
      occurredAt: '2026-12-14T10:20:00Z',
      payload: {
        body: 'STALE LEAK: 20分钟排队',
        authorId: 'u_parent_lin',
        authorName: 'Lin',
        lifecycle: 'public',
        visibility: 'public_visible',
      },
    };
    const appliedMap = engine.propagator.replaySyntheticStaleEvent(staleEvt);
    for (const accepted of Object.values(appliedMap)) {
      if (!accepted) syntheticStaleReplaysBlocked += 1;
    }
  }

  const latencies = engine.propagator.deliveryMetrics.map((m) => m.latencyMs);
  const leakAudit = engine.propagator.auditZeroLeakage();
  const postSearch = engine.propagator.searchIndex.search('蒸蛋', 'poi_harbor_noodle');
  const postSearchContainsRetracted = engine.propagator.searchIndex
    .search('20分钟', 'poi_harbor_noodle')
    .some((r) => r.doc.commentId === 'c_poi_wait_20');
  const harborSummary = engine.propagator.aiSummaries.summaries.get('place:poi_harbor_noodle');
  const aiHasStale = Boolean(
    harborSummary?.citations.some((c) => c.commentId === 'c_poi_wait_20') ||
      harborSummary?.summaryText.includes('20分钟') ||
      harborSummary?.summaryText.includes('约45分钟'),
  );
  const notif = engine.propagator.notificationPreviews.previews.get('c_poi_wait_20');
  const notificationPreviewScrubbed = Boolean(notif && notif.status === 'retracted');

  return {
    retractionOperations: operations,
    projectionDeliveries: engine.propagator.deliveryMetrics.length,
    retractionLatencyP50Ms: percentile(latencies, 0.5),
    retractionLatencyP95Ms: percentile(latencies, 0.95),
    retractionLatencyP99Ms: percentile(latencies, 0.99),
    syntheticStaleReplaysBlocked,
    staleLeaksDetected: leakAudit.leaksDetected,
    searchHitsForRetractedClaim: postSearch.length + (postSearchContainsRetracted ? 1 : 0),
    aiSummaryContainsRetractedClaim: aiHasStale,
    notificationPreviewScrubbed,
  };
}

export async function runDegradationAndCesBench(): Promise<DegradationAndCesBenchResult> {
  // Part A: Circuit breaker & risk-tiered degradation
  const chaosEngine = await createSeededEngine();
  const ml = chaosEngine.classifier as MockMLClassifier;
  ml.outageMode = true;

  // First 2 failures trip circuit breaker to 'open'
  await chaosEngine.submitAndScreenComment({
    id: 'c_trip_1',
    targetType: 'place',
    targetId: 'poi_harbor_noodle',
    authorId: 'u_new_trip_1',
    authorName: 'Newbie 1',
    authorTier: 'newcomer',
    body: 'Check my external blog https://unverified.example.invalid for menu coupons',
    provenance: { experienceEvidence: 'none' },
    idempotencyKey: 'trip-1',
    createdAt: '2026-12-14T11:00:00Z',
  });
  await chaosEngine.submitAndScreenComment({
    id: 'c_trip_2',
    targetType: 'place',
    targetId: 'poi_harbor_noodle',
    authorId: 'u_new_trip_2',
    authorName: 'Newbie 2',
    authorTier: 'newcomer',
    body: 'DM me on telegram for refund voucher',
    provenance: { experienceEvidence: 'none' },
    idempotencyKey: 'trip-2',
    createdAt: '2026-12-14T11:01:00Z',
  });
  // Verified regular patron during open outage -> low-risk graceful async audit bypass
  await chaosEngine.submitAndScreenComment({
    id: 'c_trip_lowrisk',
    targetType: 'place',
    targetId: 'poi_harbor_noodle',
    authorId: 'u_verified_patron',
    authorName: 'Verified Patron',
    authorTier: 'trusted_local',
    body: 'Lunch crowd cleared after 1:15 PM, stroller parking easy.',
    provenance: { experienceEvidence: 'verified_visit' },
    idempotencyKey: 'trip-3',
    createdAt: '2026-12-14T11:02:00Z',
  });

  // Part B: Healthy organic vs Gamed CES Streak + Bot Ring scenario
  const healthyEngine = await createSeededEngine();
  const healthyReport = evaluateMetricsFromStore({
    store: healthyEngine.store,
    propagator: healthyEngine.propagator,
    scenarioName: 'healthy_organic_poi',
  });

  const gamedEngine = await createSeededEngine();
  for (let i = 0; i < 8; i++) {
    const cid = `c_streak_${i}`;
    await gamedEngine.submitAndScreenComment({
      id: cid,
      targetType: 'place',
      targetId: 'poi_oakwood_bistro',
      authorId: `u_farmer_${i}`,
      authorName: `CheckInFarmer ${i}`,
      authorTier: 'newcomer',
      body: `打卡第${i + 1}天！路过支持一下！`,
      provenance: { experienceEvidence: 'none' },
      idempotencyKey: `streak-${i}`,
      createdAt: `2026-12-14T12:0${i}:00Z`,
    });
    for (let u = 0; u < 5; u++) {
      gamedEngine.toggleReaction({
        userId: `u_bot_ring_${u}`,
        targetType: 'thread',
        targetId: cid,
        reactionType: 'like',
        active: true,
        quarantined: true,
        idempotencyKey: `gamed-like-${i}-${u}`,
        occurredAt: '2026-12-14T12:10:00Z',
      });
    }
  }

  const gamedCesReport = evaluateMetricsFromStore({
    store: gamedEngine.store,
    propagator: gamedEngine.propagator,
    scenarioName: 'streak_and_bot_ces_trap',
    extraTelemetry: {
      shares: 18,
      follows: 14,
      genuineNegativeTotal: 4,
      genuineNegativeSuppressed: 1, // 25% suppression triggers red guardrail!
      moderatedNewcomerReturnRate: 0.22,
    },
  });

  const cesInflationPct =
    healthyReport.naiveCes.score > 0
      ? Number(
          (
            ((gamedCesReport.naiveCes.score - healthyReport.naiveCes.score) /
              healthyReport.naiveCes.score) *
            100
          ).toFixed(1),
        )
      : 0;

  return {
    circuitStateAfterOutage: chaosEngine.circuitBreaker.state,
    highRiskFailClosedCount: chaosEngine.circuitBreaker.degradedHighRiskHoldCount,
    lowRiskGracefulBypassCount: chaosEngine.circuitBreaker.degradedLowRiskBypassCount,
    healthyReport,
    gamedCesReport,
    cesInflationPct,
  };
}

export async function runFullBenchmarkSuite(): Promise<FullBenchmarkSuiteReport> {
  const hotThread = await runHotThreadStampedeBench(500);
  const staleCallbacks = await runStaleCallbackFuzzBench();
  const dualLexiconAndManipulation = await runDualLexiconAndManipulationBench();
  const retractionSla = await runRetractionSlaBench();
  const degradationAndMetrics = await runDegradationAndCesBench();

  return {
    seed: SYNTHETIC_SEED,
    generatedAt: '2026-12-14T12:00:00Z',
    hotThread,
    staleCallbacks,
    dualLexiconAndManipulation,
    retractionSla,
    degradationAndMetrics,
  };
}
