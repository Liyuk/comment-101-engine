# Repository Contract (`comment-101-engine`)

This repository provides a zero-runtime-dependency Node 24 + TypeScript implementation of the *Comment Systems 101* architecture: separated domain tables, a version-checked non-boolean moderation state machine, dual-zone Content vs Comment risk lexicons with Perspective-free classifiers, hot-thread single-flight shielding with 8-shard reaction counters, a monotonic 5-projection retraction outbox, an adversarial benchmark harness, and an interactive static workbench (`docs/`).

## Engineering Invariants

- **Runtime & TypeScript**: Target Node `>= 24.0.0` native TypeScript execution (`erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, explicit `.ts` relative extensions across `src/`, `tests/`, and `scripts/`). Keep `dependencies` empty in `package.json`.
- **Browser Compatibility Boundary**: Core engine modules compiled by `tsconfig.demo.json` (`src/index.ts`, `src/domain/*`, `src/governance/*`, `src/runtime/*`, `src/pipeline/*`, `src/metrics/*`, `src/fixtures/*`, `src/bench/suite.ts`) must never import `node:*` APIs so `tsc -p tsconfig.demo.json` emits clean ESM into `docs/lib/` for GitHub Pages.
- **Separated Domain Entities**: Never embed mutable reaction counts, moderation verdicts, or search state directly on `CommentObject`. Maintain strict separation across `CommentObject`, `CommentRelation`, `ModerationCase`, `UserReaction`, `InteractionEvent`, and rebuildable `CommentCounters`.
- **Optimistic Version & Monotonic Outbox Guarantees**: Every moderation transition and edit checks `expectedVersion`; delayed async callbacks with stale versions are rejected and audited in `rejectedCallbacks`. All 5 downstream projections (`read_cache`, `sharded_counters`, `notification_previews`, `search_vector_index`, `ai_summary_citations`) enforce monotonic `(objectVersion, seq)` watermarks and must pass `auditZeroLeakage()`.
- **Perspective-Free Screening & Dual-Zone Isolation**: Never couple toxicity detection to Jigsaw Perspective API (sunsets Dec 31, 2026). Keep `content_zone` and `comment_zone` lexicons strictly partitioned so educational anti-fraud quotes in articles do not trigger comment-zone solicitation containment, and genuine negative POI reviews are never suppressed.
- **Reproducible Seed & Demo Artifacts**: Synthetic datasets (`docs/data/seed-snapshot.json`) derive deterministically from `SYNTHETIC_SEED = 20261214`. Regenerate via `npm run build:demo` rather than hand-editing `docs/lib/` or `docs/data/`.

## Verification Gates

Run before committing or cutting a release:

```bash
npm run typecheck
npm test
npm run bench
npm run build:demo
```
