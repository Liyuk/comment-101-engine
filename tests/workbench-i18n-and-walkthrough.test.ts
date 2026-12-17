import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKBENCH_COPY,
  WALKTHROUGH_STEPS,
  localizeBlocker,
  localizeGuardrail,
  localizeStageName,
  resolveLocale,
  runWalkthroughStep,
} from '../src/index.ts';

function collectKeyPaths(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) {
    return [prefix];
  }
  const paths: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v)) {
      paths.push(next);
      assert.ok(v.length > 0, `Array at ${next} must be non-empty`);
    } else if (typeof v === 'object' && v !== null) {
      paths.push(...collectKeyPaths(v, next));
    } else {
      paths.push(next);
      if (typeof v === 'string') {
        assert.ok(v.trim().length > 0, `String at ${next} must be non-empty`);
      } else if (typeof v === 'function') {
        assert.equal(typeof v, 'function', `Expected function at ${next}`);
      }
    }
  }
  return paths;
}

describe('Workbench Bilingual Parity (EN/ZH) & 4 Production Outages Lab', () => {
  it('resolves ?lang=zh|en query parameters cleanly', () => {
    assert.equal(resolveLocale(''), 'en');
    assert.equal(resolveLocale('?tab=outbox'), 'en');
    assert.equal(resolveLocale('?lang=en'), 'en');
    assert.equal(resolveLocale('?lang=zh'), 'zh');
    assert.equal(resolveLocale('?tab=chaos&lang=zh-CN'), 'zh');
  });

  it('maintains 100% structural key parity between EN and ZH dictionaries', () => {
    const enPaths = collectKeyPaths(WORKBENCH_COPY.en).sort();
    const zhPaths = collectKeyPaths(WORKBENCH_COPY.zh).sort();
    assert.deepEqual(enPaths, zhPaths);

    assert.equal(WORKBENCH_COPY.en.topbar.versionBadge, 'v1.3.0');
    assert.equal(WORKBENCH_COPY.zh.topbar.versionBadge, 'v1.3.0');
    assert.equal(WORKBENCH_COPY.en.positioning.notLinkText, 'd1-anon-comments');
    assert.equal(WORKBENCH_COPY.zh.positioning.notLinkText, 'd1-anon-comments');
    assert.ok(WORKBENCH_COPY.en.snippet.copyBtn.length > 0);
    assert.ok(WORKBENCH_COPY.zh.snippet.copiedBtn.length > 0);

    const guardrailIds = [
      'retracted_leakage',
      'genuine_negative_suppression',
      'false_positive_rate',
      'appeal_overturn_rate',
      'manipulation_share',
      'newcomer_return_rate',
      'moderation_latency_p95',
    ];
    for (const id of guardrailIds) {
      const zh = localizeGuardrail({ id, label: 'EN', explanation: 'EN' }, 'zh');
      assert.notEqual(zh.label, 'EN');
      assert.notEqual(zh.explanation, 'EN');
    }
    for (const stage of [0, 1, 2, 3, 4] as const) {
      const zhStage = localizeStageName(stage, 'EN Stage', 'zh');
      assert.notEqual(zhStage, 'EN Stage');
    }
    assert.notEqual(localizeBlocker('Retraction leakage > 0', 'zh'), 'Retraction leakage > 0');
  });

  it('executes all 4 Production Outages deterministically with Naive Break vs Fixed Engine invariants', async () => {
    assert.equal(WALKTHROUGH_STEPS.length, 4);

    const outage1 = await runWalkthroughStep('outage1_boolean_regex');
    assert.equal(outage1.outcome.targetTab, 'governance');
    assert.equal(outage1.outcome.metrics.contentLifecycle, 'public');
    assert.equal(outage1.outcome.metrics.commentLifecycle, 'author_only_shadow');
    assert.equal(outage1.outcome.metrics.genuineNegativeLifecycle, 'public');
    assert.equal(outage1.outcome.metrics.staleCallbackBlocked, true);
    assert.equal(outage1.outcome.naive.rows.length, 4);
    assert.equal(outage1.outcome.fixed.rows.length, 4);

    const outage2 = await runWalkthroughStep('outage2_ghosting_cascade');
    assert.equal(outage2.outcome.targetTab, 'outbox');
    assert.equal(outage2.outcome.metrics.naiveLeakedSurfaces, 4);
    assert.equal(outage2.outcome.metrics.fixedLeakedSurfaces, 0);
    assert.equal(outage2.outcome.metrics.searchHitsForOldClaim, 0);
    assert.equal(outage2.outcome.metrics.leaksDetected, 0);
    assert.ok((outage2.outcome.metrics.staleDroppedCount ?? 0) > 0);

    const outage3 = await runWalkthroughStep('outage3_viral_lockup');
    assert.equal(outage3.outcome.targetTab, 'chaos');
    assert.equal(outage3.outcome.metrics.burstResult?.totalConcurrentReads, 500);
    assert.equal(outage3.outcome.metrics.burstResult?.backendQueriesExecuted, 1);
    assert.equal(outage3.outcome.metrics.burstResult?.reconciliationDrift, 0);
    assert.equal(outage3.outcome.metrics.fuzzResult?.staleCallbacksRejected, 50);
    assert.equal(outage3.outcome.metrics.fuzzResult?.staleResurrections, 0);
    assert.equal(outage3.outcome.metrics.liveCallbackBlocked, true);

    const outage4 = await runWalkthroughStep('outage4_brigading_sort');
    assert.equal(outage4.outcome.targetTab, 'metrics');
    assert.equal(outage4.outcome.metrics.naiveVerifiedRank, 9);
    assert.equal(outage4.outcome.metrics.fixedVerifiedRank, 1);
    assert.ok((outage4.outcome.metrics.manipulationResult?.voteRingAccountsQuarantined ?? 0) >= 6);
    assert.equal(outage4.outcome.metrics.healthyStage, 4);
    assert.ok((outage4.outcome.metrics.gamedStage ?? 4) < 4);
  });

  it('exposes compiled dist/ exports and CLI bench/eval commands', async () => {
    const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const distEntry = path.join(rootDir, 'dist', 'index.js');
    assert.ok(existsSync(distEntry), 'dist/index.js must exist after build');

    const distMod = await import(pathToFileURL(distEntry).href);
    assert.equal(typeof distMod.createSeededEngine, 'function');
    assert.equal(typeof distMod.DualZoneLexiconEngine, 'function');
    assert.equal(distMod.WALKTHROUGH_STEPS.length, 4);

    const cliPath = path.join(rootDir, 'bin', 'comment-101-engine.js');
    const verOut = execFileSync(process.execPath, [cliPath, '--version'], { encoding: 'utf8' }).trim();
    assert.equal(verOut, '1.3.0');

    const evalOut = execFileSync(
      process.execPath,
      [cliPath, 'eval', '--surface', 'comment_zone', '--text', '加我微信 wx_refund99'],
      { encoding: 'utf8' },
    );
    const parsedEval = JSON.parse(evalOut);
    assert.equal(parsedEval.recommendedLifecycle, 'author_only_shadow');
  });
});
