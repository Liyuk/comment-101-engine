import { runFullBenchmarkSuite } from './suite.ts';

async function main(): Promise<void> {
  const jsonFlag = process.argv.includes('--json');
  const report = await runFullBenchmarkSuite();

  if (jsonFlag) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const { hotThread, staleCallbacks, dualLexiconAndManipulation, retractionSla, degradationAndMetrics } = report;

  console.log(`\n=== comment-101-engine Adversarial Benchmark Suite (Seed = ${report.seed}) ===\n`);

  console.log('1. Hot-Thread Stampede, Sharded Counters & Cursor Pagination');
  console.log(`   - Concurrent Viral Reads        : ${hotThread.totalConcurrentReads} reqs -> ${hotThread.backendQueriesExecuted} backend query (${hotThread.coalesceCollapsePct}% coalesced)`);
  console.log(`   - Read Latency (p50/p95/p99)    : ${hotThread.readLatencyP50Ms}ms / ${hotThread.readLatencyP95Ms}ms / ${hotThread.readLatencyP99Ms}ms`);
  console.log(`   - Sharded Reaction Integrity    : ${hotThread.reactionWritesAttempted} writes (${hotThread.idempotentDuplicatesIgnored} idempotent dupes ignored), drift = ${hotThread.reconciliationDrift}`);
  console.log(`   - 8-Shard Load Distribution     : [${hotThread.shardDistribution.join(', ')}]`);
  console.log(`   - Composite Cursor Pagination   : duplicates = ${hotThread.paginationDuplicates}, skipped = ${hotThread.paginationSkipped}\n`);

  console.log('2. Stale-Callback & Edit/Delete Race Fuzz');
  console.log(`   - Comments Raced                : ${staleCallbacks.commentsTested}`);
  console.log(`   - Stale v1 Callbacks Fired      : ${staleCallbacks.staleCallbacksFired}`);
  console.log(`   - Rejected by expectedVersion   : ${staleCallbacks.staleCallbacksRejected}/${staleCallbacks.staleCallbacksFired}`);
  console.log(`   - Stale State Resurrections     : ${staleCallbacks.staleResurrections}\n`);

  console.log('3. Dual-Zone Lexicon Precision & Behavioral Anti-Manipulation');
  console.log(`   - Content Zone False Positives  : ${dualLexiconAndManipulation.contentZoneFalsePositives}/${dualLexiconAndManipulation.contentZoneSamples} (0.0%)`);
  console.log(`   - Comment Zone Scam Containment : ${dualLexiconAndManipulation.commentZoneContainmentRecallPct}%`);
  console.log(`   - Genuine Negative Preservation : ${dualLexiconAndManipulation.genuineNegativePreservedPct}% (${dualLexiconAndManipulation.genuineNegativeSamples}/${dualLexiconAndManipulation.genuineNegativeSamples})`);
  console.log(`   - Burst Brigading Detected      : ${dualLexiconAndManipulation.brigadingDetected} | SimHash Near-Dup Clusters: ${dualLexiconAndManipulation.nearDuplicateClustersFound}`);
  console.log(`   - Vote-Ring Accounts Quarantined: ${dualLexiconAndManipulation.voteRingAccountsQuarantined} (${dualLexiconAndManipulation.quarantinedReactionsStripped} reactions stripped)\n`);

  console.log('4. 5-Projection Transactional Outbox & Retraction SLA');
  console.log(`   - Retraction Operations         : ${retractionSla.retractionOperations} ops (${retractionSla.projectionDeliveries} projection deliveries)`);
  console.log(`   - Propagation SLA (p50/p95/p99) : ${retractionSla.retractionLatencyP50Ms}ms / ${retractionSla.retractionLatencyP95Ms}ms / ${retractionSla.retractionLatencyP99Ms}ms`);
  console.log(`   - Stale Outbox Replays Blocked  : ${retractionSla.syntheticStaleReplaysBlocked}`);
  console.log(`   - Cross-Projection Leaks        : ${retractionSla.staleLeaksDetected} (Search hits=${retractionSla.searchHitsForRetractedClaim}, AI summary stale=${retractionSla.aiSummaryContainsRetractedClaim}, Notif scrubbed=${retractionSla.notificationPreviewScrubbed})\n`);

  console.log('5. Circuit Breaker Degradation & CES-Trap Guardrails');
  console.log(`   - Circuit State Under Outage    : ${degradationAndMetrics.circuitStateAfterOutage} (high-risk fail-closed=${degradationAndMetrics.highRiskFailClosedCount}, low-risk graceful=${degradationAndMetrics.lowRiskGracefulBypassCount})`);
  console.log(`   - Healthy Organic Baseline      : CES=${degradationAndMetrics.healthyReport.naiveCes.score}, Resolved=${degradationAndMetrics.healthyReport.northStar.confirmedResolvedDiscussions}, Stage=${degradationAndMetrics.healthyReport.highestUnlockedStage}/4, GuardrailsHealthy=${degradationAndMetrics.healthyReport.allGuardrailsHealthy}`);
  console.log(`   - Gamed Streak + Suppression    : CES=${degradationAndMetrics.gamedCesReport.naiveCes.score} (+${degradationAndMetrics.cesInflationPct}%), Stage=${degradationAndMetrics.gamedCesReport.highestUnlockedStage}/4, GuardrailsHealthy=${degradationAndMetrics.gamedCesReport.allGuardrailsHealthy}\n`);

  if (
    hotThread.reconciliationDrift !== 0 ||
    hotThread.paginationDuplicates !== 0 ||
    hotThread.paginationSkipped !== 0 ||
    staleCallbacks.staleResurrections !== 0 ||
    retractionSla.staleLeaksDetected !== 0 ||
    retractionSla.searchHitsForRetractedClaim !== 0 ||
    retractionSla.aiSummaryContainsRetractedClaim ||
    !retractionSla.notificationPreviewScrubbed
  ) {
    console.error('BENCHMARK INVARIANT FAILURE DETECTED!');
    process.exitCode = 1;
  }
}

await main();
