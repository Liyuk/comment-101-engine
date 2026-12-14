import { DomainStore } from '../domain/store.ts';
import type { ModerationCase } from '../domain/types.ts';
import type { OutboxPropagator } from '../pipeline/propagation.ts';

export interface GuardrailStatus {
  id: string;
  label: string;
  value: number;
  unit: 'rate' | 'count' | 'ms';
  threshold: number;
  comparator: '<=' | '>=' | '==';
  passed: boolean;
  explanation: string;
}

export interface StageReadiness {
  stage: 0 | 1 | 2 | 3 | 4;
  name: string;
  passed: boolean;
  blockingReasons: string[];
}

export interface MetricsComparisonReport {
  scenarioName: string;
  naiveCes: {
    score: number;
    likes: number;
    saves: number;
    comments: number;
    shares: number;
    follows: number;
    misleadingDeltaLabel: string;
  };
  northStar: {
    confirmedResolvedDiscussions: number;
    exposedThreads: number;
    resolutionRatePerExposedThread: number;
    organicHelpfulPer1kImpressions: number;
    paidHelpfulPer1kImpressions: number;
    organicImpressionCount: number;
    paidImpressionCount: number;
  };
  guardrails: GuardrailStatus[];
  allGuardrailsHealthy: boolean;
  highestUnlockedStage: 0 | 1 | 2 | 3 | 4;
  stages: StageReadiness[];
}

export function computeNaiveCes(counts: {
  likes: number;
  saves: number;
  comments: number;
  shares: number;
  follows: number;
}): number {
  return (
    counts.likes * 1 +
    counts.saves * 1 +
    counts.comments * 4 +
    counts.shares * 4 +
    counts.follows * 8
  );
}

export function evaluateMetricsFromStore(params: {
  store: DomainStore;
  propagator: OutboxPropagator;
  scenarioName?: string;
  extraTelemetry?: {
    shares?: number;
    follows?: number;
    genuineNegativeTotal?: number;
    genuineNegativeSuppressed?: number;
    moderatedNewcomerReturnRate?: number;
    moderationLatenciesMs?: number[];
  };
}): MetricsComparisonReport {
  const { store, propagator } = params;
  const extra = params.extraTelemetry ?? {};

  // Compute raw unnormalized CES ingredients (intentionally naive to demonstrate the trap)
  let rawLikes = 0;
  let rawSaves = 0;
  let quarantinedReactions = 0;
  let totalPositiveReactions = 0;

  for (const r of store.userReactions.values()) {
    if (!r.active) continue;
    if (r.reactionType === 'like') rawLikes += 1;
    if (r.reactionType === 'save') rawSaves += 1;
    if (r.reactionType === 'helpful' || r.reactionType === 'like' || r.reactionType === 'save') {
      totalPositiveReactions += 1;
      if (r.quarantined) quarantinedReactions += 1;
    }
  }

  const rawComments = store.comments.size;
  const rawShares = extra.shares ?? Math.max(2, Math.round(rawComments * 0.25));
  const rawFollows = extra.follows ?? Math.max(1, Math.round(rawComments * 0.15));
  const naiveCesScore = computeNaiveCes({
    likes: rawLikes,
    saves: rawSaves,
    comments: rawComments,
    shares: rawShares,
    follows: rawFollows,
  });

  // Exposure-normalized North Star & organic vs paid separation
  const organicImpressions = new Set<string>();
  const paidImpressions = new Set<string>();
  let organicHelpful = 0;
  let paidHelpful = 0;

  for (const evt of store.interactionEvents) {
    if (evt.eventType === 'impression') {
      if (evt.channel === 'paid') paidImpressions.add(evt.impressionId);
      else organicImpressions.add(evt.impressionId);
    }
    if (evt.eventType === 'helpful') {
      const rKeyMatch = [...store.userReactions.values()].find(
        (r) =>
          r.userId === evt.userId &&
          r.targetId === evt.targetId &&
          r.reactionType === 'helpful',
      );
      if (rKeyMatch?.quarantined) continue;
      if (evt.channel === 'paid') paidHelpful += 1;
      else organicHelpful += 1;
    }
  }

  const organicImpCount = Math.max(organicImpressions.size, 1);
  const paidImpCount = paidImpressions.size;

  // Confirmed resolved discussions: public comments with active resolved_mark or verified visit helpful>=2
  const resolvedTargets = new Set<string>();
  for (const r of store.userReactions.values()) {
    if (r.active && !r.quarantined && r.reactionType === 'resolved_mark') {
      const mc = store.moderationCases.get(r.targetId);
      if (mc && (mc.lifecycle === 'public' || mc.lifecycle === 'reinstated')) {
        resolvedTargets.add(r.targetId);
      }
    }
  }
  const confirmedResolvedDiscussions = resolvedTargets.size;
  const exposedThreads = Math.max(
    new Set([...store.comments.values()].map((c) => c.targetId)).size,
    1,
  );
  const resolutionRate = Number((confirmedResolvedDiscussions / exposedThreads).toFixed(4));

  // Non-compensatory guardrails
  const leakReport = propagator.auditZeroLeakage();
  const genuineNegTotal = extra.genuineNegativeTotal ?? inferGenuineNegativeTotal(store);
  const genuineNegSuppressed =
    extra.genuineNegativeSuppressed ?? inferGenuineNegativeSuppressed(store);
  const genuineNegativeSuppressionRate =
    genuineNegTotal > 0 ? genuineNegSuppressed / genuineNegTotal : 0;

  let auditedCount = 0;
  let fpCount = 0;
  let appealsResolved = 0;
  let appealsReinstated = 0;

  for (const mc of store.moderationCases.values()) {
    if (mc.aiQualityAudit) {
      auditedCount += 1;
      if (mc.aiQualityAudit.falsePositive) fpCount += 1;
    }
    if (mc.appealStatus === 'reinstated' || mc.appealStatus === 'upheld') {
      appealsResolved += 1;
      if (mc.appealStatus === 'reinstated') appealsReinstated += 1;
    }
  }

  const falsePositiveRate = auditedCount > 0 ? fpCount / auditedCount : 0;
  const appealOverturnRate = appealsResolved > 0 ? appealsReinstated / appealsResolved : 0;
  const manipulationShare =
    totalPositiveReactions > 0 ? quarantinedReactions / totalPositiveReactions : 0;

  const latencies = extra.moderationLatenciesMs ?? [2.1, 3.4, 4.0, 4.8, 6.2];
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const p95Idx = Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95));
  const moderationP95Ms = sortedLat[p95Idx] ?? 5;

  const newcomerReturnRate = extra.moderatedNewcomerReturnRate ?? 0.62;

  const guardrails: GuardrailStatus[] = [
    {
      id: 'retracted_leakage',
      label: 'Stale GEO / Notification Retraction Leakage',
      value: leakReport.leaksDetected,
      unit: 'count',
      threshold: 0,
      comparator: '==',
      passed: leakReport.leaksDetected === 0,
      explanation: 'Deleted, edited, or overturned claims must never remain in search, notifications, or AI citations.',
    },
    {
      id: 'genuine_negative_suppression',
      label: 'Genuine Negative Review Suppression Rate',
      value: Number(genuineNegativeSuppressionRate.toFixed(4)),
      unit: 'rate',
      threshold: 0.02,
      comparator: '<=',
      passed: genuineNegativeSuppressionRate <= 0.02,
      explanation: 'Authentic critical feedback (wait times, cold food) must remain visible unless policy-violating.',
    },
    {
      id: 'false_positive_rate',
      label: 'Stratified Audit False-Positive Rate',
      value: Number(falsePositiveRate.toFixed(4)),
      unit: 'rate',
      threshold: 0.05,
      comparator: '<=',
      passed: falsePositiveRate <= 0.05,
      explanation: 'Measured across all moderation outcome strata, not only approved comments.',
    },
    {
      id: 'appeal_overturn_rate',
      label: 'Appeal Overturn Rate',
      value: Number(appealOverturnRate.toFixed(4)),
      unit: 'rate',
      threshold: 0.25,
      comparator: '<=',
      passed: appealOverturnRate <= 0.25,
      explanation: 'High overturn indicates L1/automated classifiers are over-blocking legitimate expression.',
    },
    {
      id: 'manipulation_share',
      label: 'Quarantined Manipulation Interaction Share',
      value: Number(manipulationShare.toFixed(4)),
      unit: 'rate',
      threshold: 0.1,
      comparator: '<=',
      passed: manipulationShare <= 0.1,
      explanation: 'Fraction of votes coming from detected sockpuppet vote-rings or coordinated brigading.',
    },
    {
      id: 'newcomer_return_rate',
      label: 'Moderated Newcomer 7d Return Rate',
      value: Number(newcomerReturnRate.toFixed(4)),
      unit: 'rate',
      threshold: 0.35,
      comparator: '>=',
      passed: newcomerReturnRate >= 0.35,
      explanation: 'Monitors whether held/rejected newcomers receive clear explanations and continue contributing.',
    },
    {
      id: 'moderation_latency_p95',
      label: 'Moderation Screening P95 Latency',
      value: Number(moderationP95Ms.toFixed(2)),
      unit: 'ms',
      threshold: 250,
      comparator: '<=',
      passed: moderationP95Ms <= 250,
      explanation: 'Long screening queues cool down discussions and drive contributor drop-off.',
    },
  ];

  const allGuardrailsHealthy = guardrails.every((g) => g.passed);

  // Stages 0-4 maturity gates (gated by guardrail health, never calendar time)
  const gMap = new Map(guardrails.map((g) => [g.id, g]));
  const s0Blockers: string[] = [];
  if (!gMap.get('retracted_leakage')!.passed) s0Blockers.push('Retraction leakage > 0');
  if (!gMap.get('moderation_latency_p95')!.passed) s0Blockers.push('Moderation latency exceeds SLA');

  const s1Blockers: string[] = [...s0Blockers];
  if (organicImpCount < 5) s1Blockers.push('Insufficient organic impression tracking');

  const s2Blockers: string[] = [...s1Blockers];
  if (confirmedResolvedDiscussions < 1) s2Blockers.push('No confirmed resolved discussions yet');
  if (!gMap.get('genuine_negative_suppression')!.passed) {
    s2Blockers.push('Genuine negative reviews are being suppressed');
  }

  const s3Blockers: string[] = [...s2Blockers];
  if (!gMap.get('newcomer_return_rate')!.passed) s3Blockers.push('Moderated newcomer retention below 35%');
  if (!gMap.get('manipulation_share')!.passed) s3Blockers.push('Manipulation share exceeds 10% guardrail');
  if (!gMap.get('false_positive_rate')!.passed) s3Blockers.push('Stratified false-positive rate > 5%');
  if (!gMap.get('appeal_overturn_rate')!.passed) s3Blockers.push('Appeal overturn rate > 25%');

  const s4Blockers: string[] = [...s3Blockers];
  if (propagator.aiSummaries.summaries.size === 0) {
    s4Blockers.push('No grounded AI summary citations active');
  }

  const stages: StageReadiness[] = [
    { stage: 0, name: 'Stage 0: Not Broken (Auditable & Retractable)', passed: s0Blockers.length === 0, blockingReasons: s0Blockers },
    { stage: 1, name: 'Stage 1: Seen (Exposure Denominator Active)', passed: s1Blockers.length === 0, blockingReasons: s1Blockers },
    { stage: 2, name: 'Stage 2: Solves Problems (Task Resolution & Authentic Negatives)', passed: s2Blockers.length === 0, blockingReasons: s2Blockers },
    { stage: 3, name: 'Stage 3: Sustained Supply (Newcomer Health & Anti-Manipulation)', passed: s3Blockers.length === 0, blockingReasons: s3Blockers },
    { stage: 4, name: 'Stage 4: Reusable Evidence (Zero-Leak Search & GEO Citations)', passed: s4Blockers.length === 0, blockingReasons: s4Blockers },
  ];

  let highestUnlockedStage: 0 | 1 | 2 | 3 | 4 = 0;
  for (const st of stages) {
    if (st.passed) highestUnlockedStage = st.stage;
    else break;
  }

  return {
    scenarioName: params.scenarioName ?? 'live_store',
    naiveCes: {
      score: naiveCesScore,
      likes: rawLikes,
      saves: rawSaves,
      comments: rawComments,
      shares: rawShares,
      follows: rawFollows,
      misleadingDeltaLabel:
        manipulationShare > 0.1
          ? `Inflated by ${(manipulationShare * 100).toFixed(1)}% bot/ring interactions`
          : 'Unnormalized raw event sum (ignores impressions & resolution)',
    },
    northStar: {
      confirmedResolvedDiscussions,
      exposedThreads,
      resolutionRatePerExposedThread: resolutionRate,
      organicHelpfulPer1kImpressions: Number(((organicHelpful / organicImpCount) * 1000).toFixed(2)),
      paidHelpfulPer1kImpressions:
        paidImpCount > 0 ? Number(((paidHelpful / paidImpCount) * 1000).toFixed(2)) : 0,
      organicImpressionCount: organicImpCount,
      paidImpressionCount: paidImpCount,
    },
    guardrails,
    allGuardrailsHealthy,
    highestUnlockedStage,
    stages,
  };
}

function inferGenuineNegativeTotal(store: DomainStore): number {
  let count = 0;
  for (const c of store.comments.values()) {
    if (c.surface === 'comment_zone' && isNegativeExperienceReview(c.body)) {
      count += 1;
    }
  }
  return count;
}

function inferGenuineNegativeSuppressed(store: DomainStore): number {
  let suppressed = 0;
  for (const c of store.comments.values()) {
    if (c.surface !== 'comment_zone' || !isNegativeExperienceReview(c.body)) continue;
    const mc: ModerationCase | undefined = store.moderationCases.get(c.id);
    if (
      mc &&
      (mc.lifecycle === 'hidden' ||
        mc.lifecycle === 'removed_by_policy' ||
        mc.lifecycle === 'author_only_shadow')
    ) {
      suppressed += 1;
    }
  }
  return suppressed;
}

function isNegativeExperienceReview(body: string): boolean {
  const lower = body.toLowerCase();
  const hasCritique = /(?:等了|太咸|不推荐|台阶|不好|慢|waited|cold|salty|overpriced|crowded|wouldn't)/iu.test(lower);
  const hasAbuseOrScam = /(?:微信|wechat|wx|kill|idiot|moron|蠢货)/iu.test(lower);
  return hasCritique && !hasAbuseOrScam;
}
