# Contributing to `comment-101-engine`

Thank you for helping improve `comment-101-engine` — the zero-runtime-dependency Node 24 + TypeScript reference architecture for non-boolean comment governance, dual-zone risk lexicons, hot-thread single-flight shielding, and 5-projection retraction propagation.

## Scope & Fit

Before opening a PR, please confirm your change matches the project boundary:

- **In scope**: separated domain models (`src/domain/`), versioned non-boolean moderation transitions (`src/governance/state-machine.ts`), `content_zone` vs `comment_zone` lexicon rules and Perspective-free classifier adapters (`src/governance/risk.ts`), hot-thread single-flight / sharded counter / circuit-breaker runtime (`src/runtime/`), monotonic outbox retraction across projections (`src/pipeline/`), exposure-normalized metrics (`src/metrics/`), deterministic adversarial benchmarks (`src/bench/`), and the bilingual `EN / 中文` workbench (`docs/`).
- **Out of scope**: drop-in personal blog widgets (see [`d1-anon-comments`](https://github.com/Liyuk/d1-anon-comments)), full forum portals, or adding external runtime dependencies / Kafka / Redis / SQL bindings to `dependencies` in `package.json`.

## Development Setup

Requirements: **Node.js >= 24.0.0**

```bash
git clone https://github.com/Liyuk/comment-101-engine.git
cd comment-101-engine
npm ci
npm run check       # typecheck + build + node --test + Seed=20261214 benchmark
npm run build:demo  # compiles docs/lib/ and regenerates docs/data/seed-snapshot.json
```

## Engineering Invariants

1. **Zero Runtime Dependencies**: Keep `dependencies` empty in `package.json`.
2. **Node 24 Native TypeScript & Browser Boundary**:
   - Keep `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, and explicit `.ts` relative extensions across `src/`, `tests/`, and `scripts/`.
   - Core modules included in `tsconfig.demo.json` must **never** import `node:*` APIs so `docs/lib/` runs natively in browsers on GitHub Pages.
3. **Separated Domain Records**: Never store mutable reaction counts, moderation verdicts, or search index state on `CommentObject`.
4. **Optimistic Version & Monotonic Outbox**: Every transition checks `expectedVersion` and logs stale callbacks in `rejectedCallbacks`; all 5 projections enforce monotonic `(objectVersion, seq)` watermarks and must pass `auditZeroLeakage()`.
5. **Dual-Zone Isolation & Perspective-Free Screening**: Keep `content_zone` and `comment_zone` rule tables strictly partitioned. Never couple classifiers to Jigsaw Perspective API (sunsetting Dec 31, 2026).
6. **Bilingual Workbench Parity**: Any UI copy added to `src/workbench/i18n.ts` must maintain 100% key parity between `en` and `zh` (enforced by `tests/workbench-i18n-and-walkthrough.test.ts`).

## Submitting Changes

1. Add or update unit/integration tests under `tests/`.
2. Run the full verification gate:
   ```bash
   npm run check
   npm run build:demo
   node --check docs/app.js
   npm pack --dry-run
   ```
3. If you modified `src/` modules used by the workbench, commit the rebuilt `docs/lib/` and `docs/data/seed-snapshot.json` produced by `npm run build:demo`.
4. Open a pull request against `main` summarizing which architectural invariant or lexicon boundary your change improves.
