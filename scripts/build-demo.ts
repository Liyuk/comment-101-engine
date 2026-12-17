import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFullBenchmarkSuite } from '../src/bench/suite.ts';
import { PERSPECTIVE_SUNSET_NOTICE } from '../src/governance/risk.ts';
import { SEED_TARGETS, SYNTHETIC_SEED } from '../src/fixtures/seed-20261214.ts';

async function main(): Promise<void> {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const pkgRaw = await readFile(path.join(rootDir, 'package.json'), 'utf8');
  const pkg = JSON.parse(pkgRaw) as { version: string };

  const dataDir = path.join(rootDir, 'docs', 'data');
  await mkdir(dataDir, { recursive: true });

  const benchReport = await runFullBenchmarkSuite();

  const snapshot = {
    version: pkg.version,
    seed: SYNTHETIC_SEED,
    perspectiveSunsetNotice: PERSPECTIVE_SUNSET_NOTICE,
    targets: SEED_TARGETS,
    benchmarkReport: benchReport,
  };

  const outPath = path.join(dataDir, 'seed-snapshot.json');
  await writeFile(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${path.relative(rootDir, outPath)} (v${pkg.version}, Seed=${SYNTHETIC_SEED})`);
}

await main();
