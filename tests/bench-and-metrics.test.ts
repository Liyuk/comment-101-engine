import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runFullBenchmarkSuite } from '../src/bench/suite.ts';

describe('Adversarial Benchmark Suite & CES-Trap Guardrails (Seed = 20261214)', () => {
  it('passes all deterministic chaos, SLA, anti-manipulation, and metric-trap invariants', async () => {
    const report = await runFullBenchmarkSuite();

    assert.equal(report.seed, 20261214);
    assert.equal(report.hotThread.totalConcurrentReads, 500);
    assert.equal(report.hotThread.backendQueriesExecuted, 1);
    assert.equal(report.hotThread.coalescedRequests, 499);
    assert.equal(report.hotThread.reconciliationDrift, 0);
    assert.equal(report.hotThread.paginationDuplicates, 0);
    assert.equal(report.hotThread.paginationSkipped, 0);

    assert.equal(report.staleCallbacks.staleCallbacksFired, 50);
    assert.equal(report.staleCallbacks.staleCallbacksRejected, 50);
    assert.equal(report.staleCallbacks.staleResurrections, 0);

    assert.equal(report.dualLexiconAndManipulation.contentZoneFalsePositives, 0);
    assert.equal(report.dualLexiconAndManipulation.commentZoneContainmentRecallPct, 100);
    assert.equal(report.dualLexiconAndManipulation.genuineNegativePreservedPct, 100);
    assert.equal(report.dualLexiconAndManipulation.brigadingDetected, true);
    assert.equal(report.dualLexiconAndManipulation.voteRingAccountsQuarantined, 6);

    assert.equal(report.retractionSla.staleLeaksDetected, 0);
    assert.equal(report.retractionSla.searchHitsForRetractedClaim, 0);
    assert.equal(report.retractionSla.aiSummaryContainsRetractedClaim, false);
    assert.equal(report.retractionSla.notificationPreviewScrubbed, true);
    assert.equal(report.retractionSla.syntheticStaleReplaysBlocked, 50);

    assert.equal(report.degradationAndMetrics.circuitStateAfterOutage, 'open');
    assert.equal(report.degradationAndMetrics.healthyReport.allGuardrailsHealthy, true);
    assert.equal(report.degradationAndMetrics.healthyReport.highestUnlockedStage, 4);
    assert.equal(report.degradationAndMetrics.gamedCesReport.allGuardrailsHealthy, false);
    assert.ok(report.degradationAndMetrics.cesInflationPct > 100);
    assert.ok(report.degradationAndMetrics.gamedCesReport.highestUnlockedStage < 4);
  });
});
