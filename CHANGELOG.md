# Changelog

All notable changes to `comment-101-engine` are documented in this file.

## [1.3.0] - 2026-12-17

### Added
- **4 Production Comment Outages Lab (`💥 Watch Naive Break` vs `🛡️ Run Fixed Engine`) (`src/workbench/walkthrough.ts`, `src/workbench/i18n.ts`, `docs/index.html`, `docs/app.js`, `docs/styles.css`)**: Expanded `WALKTHROUGH_STEPS` from 3 to 4 interactive Production Outages front and center:
  1. **Outage 1 · Boolean `deleted=true` & Keyword Regex Chaos** (`src/governance/state-machine.ts`, `src/governance/risk.ts`): Replays an anti-scam quote & genuine negative critique vs scam bait + delayed `v1` callback race.
  2. **Outage 2 · Deleted Comment Ghosting Across 5 Read Surfaces** (`src/pipeline/propagation.ts`): Demonstrates Naive `4/5` downstream surface leakage vs Fixed versioned Outbox cascade (`0/5 leaked`).
  3. **Outage 3 · Viral Thread `500 → 1,200 QPS` `SELECT COUNT(*)` Lockup & Counter Drift** (`src/runtime/hot-thread.ts`): Contrasts DB row-lock contention (`p99 1,840 ms`, `drift -37`) against single-flight coalescing (`500 → 1` query, `99.8%`) and 8-shard idempotent counters (`drift 0`).
  4. **Outage 4 · Early-Bird & Brigading Sort Gaming** (`src/metrics/evaluation.ts`, `src/runtime/hot-thread.ts`): Simulates 180 coordinated downvotes burying a verified helpful answer to `#9`, while **Wilson Lower Bound + Author/Evidence Trust Weighting** + ring quarantine keeps it at `#1` and blocks CES traps at `Stage 1/4`.
- **5-Second Reader Answer Strip & Plain-Language Outage Blocks**: Top strip immediately answers **The Trap**, **What This Teaches**, and **Companion Pick** (contrasting `d1-anon-comments` for 10-minute Astro blog comment boxes vs `comment-101-engine` for high-concurrency moderation & cascade deletion architecture); every outage stage renders **What Breaks in Naive Code**, **Live Simulation Diff**, and **What You Learn + Source Module**.

### Changed
- **Dynamic Version Sync in Demo Snapshot (`scripts/build-demo.ts`)**: Reads `version` directly from `package.json` so `docs/data/seed-snapshot.json` stays 100% synced on `npm run build:demo`.
- **Bilingual & Outage Lab Tests (`tests/workbench-i18n-and-walkthrough.test.ts`)**: Verifies all 4 deterministic outage scenarios (`Naive Break` vs `Fixed Engine`), 100% EN/ZH structural parity, `dist/` exports, and CLI `v1.3.0`.

## [1.2.0] - 2026-12-17

### Changed
- **Visual Identity De-Homogenization — Systems Engineering Blueprint (`docs/styles.css`, `docs/index.html`, `docs/app.js`)**: Redesigned the workbench with a dark slate engineering topbar (`#0F172A`), cool blueprint grid workspace (`#F4F7FB`), crisp cyan (`#0284C7`) and indigo (`#4F46E5`) state-machine transition highlights, and crystal-clear monospaced state badges (`public` / `author_only_shadow` / `held` / `rejected` / `retracted`). Removed the `Seed 20261214` / `演示种子` pill and any `Zero external CDN` clutter from header chrome while preserving full `EN / 中文` bilingual parity and single-row top controls.
- **Adoptable Engine & CLI Quickstart Panel (`docs/index.html`, `docs/app.js`, `src/workbench/i18n.ts`)**: Added a compact, copyable `TS Import` / `npx Bench / Eval` code strip inside the positioning card alongside the explicit `d1-anon-comments` contrast callout for personal Astro blog owners.

### Added
- **Clean TypeScript Build & CLI Packaging (`tsconfig.build.json`, `bin/comment-101-engine.js`, `package.json`)**: Added `npm run build` emitting `dist/*.js` and `dist/*.d.ts` declarations matching `"exports"`, a zero-dependency `comment-101-engine` CLI (`bench [--json]`, `eval --surface ... --text "..."`), and an explicit `"files"` list verified via `npm pack --dry-run` to exclude `docs/screenshots/` and `tests/`.
- **Open-Source Governance & Issue Templates (`CONTRIBUTING.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/`)**: Added project-specific contribution invariants, security disclosure policy, and structured YAML issue forms (`lexicon-false-positive.yml`, `bug-report.yml`, `config.yml`).

## [1.1.0] - 2026-12-14

### Added
- **Crystal-Clear Positioning & Production-Boundary Banner (`docs/index.html`, `src/workbench/i18n.ts`, `README.md`, `README.zh-CN.md`, `docs/PROJECT_STORY.md`)**: Explains in 5 seconds what `comment-101-engine` is (executable reference architecture and failure-mode simulator for mid/large UGC comment platforms), its production adaptation boundary (pure-TypeScript core modules reflect production contracts; repository runs on in-memory simulated storage without Kafka/Redis/SQL for millisecond chaos testing), and what it is NOT (pointing personal Astro blog users to `d1-anon-comments`).
- **Guided 3-Step Interactive Walkthrough (`src/workbench/walkthrough.ts`, `docs/index.html`, `docs/app.js`)**: Adds 3 interactive Guided Tour / 导览剧本 cards right above the tabs so anyone can run Step 1 (Dual-Zone Lexicon), Step 2 (5-Projection Retraction Cascade), and Step 3 (500× Viral Spike & Stale-Callback Race) with one click, auto-navigating to the relevant state and highlighting live outcomes.
- **Full ZH/EN Bilingual Interactive Workbench (`src/workbench/i18n.ts`, `?lang=zh|en`, `EN / 中文` toggle)**: Translates all 4 tabs, KPI cards, positioning banner, 3-step guided tour, dropdowns, action buttons, SVG chart labels, and guardrail matrices across English and Simplified Chinese.
- **Bilingual & Walkthrough Test Coverage (`tests/workbench-i18n-and-walkthrough.test.ts`)**: Verifies `?lang=` resolution, 100% EN/ZH structural key parity, localized guardrail/stage tables, and all 3 deterministic guided walkthrough runs (`17/17` tests passing).

## [1.0.0] - 2026-12-14

### Added
- **Separated Domain & Storage Model (`src/domain/`)**: Strictly separates `CommentObject` (immutable revision history and decomposed `ProvenanceMetadata`), `CommentRelation` (target anchoring and enforced `depth <= 1` with independent `replyToUserId`), `ModerationCase` (`lifecycle × visibility × riskTier × appealStatus`), `UserReaction`, `InteractionEvent`, and rebuildable sharded `CommentCounters` with `idempotencyKey` deduplication.
- **Version-Checked Non-Boolean Moderation State Machine (`src/governance/state-machine.ts`)**: Implements explicit lifecycle transitions (`submitted -> pre_screened -> pending_manual -> public | folded | author_only_shadow | hidden | deleted_by_user | removed_by_policy -> appealed -> reinstated | upheld`), optimistic `expectedVersion` concurrency rejection of stale callbacks, evidence-backed merchant disputes that keep reviews visible during verification, and stratified AI quality auditing across all outcome strata.
- **Dual-Zone Risk Engine & Perspective-Free Classifiers (`src/governance/risk.ts`)**: Enforces separate `content_zone` and `comment_zone` lexicon tables with scoped expiring allowlists, spaced-obfuscation normalization, and genuine negative review preservation; decouples screening behind `ModerationClassifier` (`RuleBasedClassifier`, `MockMLClassifier`, `BYOKModerationAdapter` — avoiding Jigsaw Perspective API ahead of its Dec 31, 2026 shutdown); adds burst brigading, 64-bit SimHash / 3-gram Jaccard near-duplicate clustering, and sockpuppet vote-ring detectors.
- **Hot-Thread Single-Flight Shield & Sharded Counters (`src/runtime/hot-thread.ts`)**: Single-flight read coalescing keyed by `(targetType, targetId, sortMode, contentVersion, cursor, viewerScope)`, 8-shard reaction counters with authoritative reconciliation, Wilson-score + time-decay + evidence-quality ranking, stable composite `(sortScore, commentId)` cursor pagination, and a risk-tiered circuit breaker.
- **Transactional Outbox & 5-Projection Retraction Propagator (`src/pipeline/propagation.ts`)**: Monotonic `(objectVersion, seq)` outbox propagating edits, folds, retractions, deletions, and POI merges across `read_cache`, `sharded_counters`, `notification_previews`, `search_vector_index`, and `ai_summary_citations` with per-consumer pause/flush controls and `auditZeroLeakage()`.
- **Adversarial Benchmark Suite, Metrics Evaluator & Interactive Workbench (`src/bench/`, `src/metrics/`, `docs/`)**: Deterministic `Seed = 20261214` suite verifying 500x viral bursts, 50x stale-callback races, dual-lexicon precision, 5-projection retraction SLAs, and exposure-normalized North Star vs CES-trap guardrails alongside a zero-CDN GitHub Pages workbench.
