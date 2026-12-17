#!/usr/bin/env node
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const pkg = require(path.join(rootDir, 'package.json'));

const distEntry = path.join(rootDir, 'dist', 'index.js');
const srcEntry = path.join(rootDir, 'src', 'index.ts');
const entryUrl = pathToFileURL(existsSync(distEntry) ? distEntry : srcEntry).href;

const {
  DualZoneLexiconEngine,
  runFullBenchmarkSuite,
} = await import(entryUrl);

function printHelp() {
  console.log(`comment-101-engine v${pkg.version}

Usage:
  comment-101-engine bench [--json]
  comment-101-engine eval --surface <comment_zone|content_zone> --text "<copy>"
  comment-101-engine --version
  comment-101-engine --help
`);
}

function getFlagValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log(pkg.version);
    return;
  }

  const command = args[0] && !args[0].startsWith('-') ? args[0] : 'bench';

  if (command === 'eval') {
    const surface = getFlagValue(args, '--surface') ?? 'comment_zone';
    const text = getFlagValue(args, '--text');
    if (surface !== 'comment_zone' && surface !== 'content_zone') {
      console.error(`Invalid --surface "${surface}". Expected "comment_zone" or "content_zone".`);
      process.exitCode = 1;
      return;
    }
    if (!text) {
      console.error('Missing --text "<copy>" argument for eval.');
      process.exitCode = 1;
      return;
    }
    const lexicon = new DualZoneLexiconEngine();
    const evaluation = lexicon.evaluate({ body: text, surface });
    console.log(JSON.stringify(evaluation, null, 2));
    return;
  }

  if (command !== 'bench') {
    console.error(`Unknown command "${command}". Run with --help for usage.`);
    process.exitCode = 1;
    return;
  }

  const report = await runFullBenchmarkSuite();
  if (args.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const { hotThread, staleCallbacks, dualLexiconAndManipulation, retractionSla, degradationAndMetrics } = report;
  console.log(`comment-101-engine v${pkg.version} (Seed=${report.seed})`);
  console.log(`- Hot-Thread Coalesce : ${hotThread.totalConcurrentReads} -> ${hotThread.backendQueriesExecuted} query (${hotThread.coalesceCollapsePct}%), drift=${hotThread.reconciliationDrift}`);
  console.log(`- Stale Race Fuzz     : ${staleCallbacks.staleCallbacksRejected}/${staleCallbacks.staleCallbacksFired} blocked, resurrections=${staleCallbacks.staleResurrections}`);
  console.log(`- Dual-Zone Precision : contentFP=${dualLexiconAndManipulation.contentZoneFalsePositives}/${dualLexiconAndManipulation.contentZoneSamples}, commentCatch=${dualLexiconAndManipulation.commentZoneContainmentRecallPct}%, negatives=${dualLexiconAndManipulation.genuineNegativePreservedPct}%`);
  console.log(`- 5-Proj Retraction   : p95=${retractionSla.retractionLatencyP95Ms}ms, leaks=${retractionSla.staleLeaksDetected}, staleReplaysBlocked=${retractionSla.syntheticStaleReplaysBlocked}`);
  console.log(`- CES-Trap Guardrail  : healthy=Stage ${degradationAndMetrics.healthyReport.highestUnlockedStage}/4, gamed=Stage ${degradationAndMetrics.gamedCesReport.highestUnlockedStage}/4 (+${degradationAndMetrics.cesInflationPct}% CES)`);
}

await main();
