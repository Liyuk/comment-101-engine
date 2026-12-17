# comment-101-engine

[中文说明](./README.zh-CN.md) · [Interactive Outages Lab (EN)](https://liyuk.github.io/comment-101-engine/?lang=en) · [交互故障实验室 (中文)](https://liyuk.github.io/comment-101-engine/?lang=zh) · [Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md) · [Project Story](./docs/PROJECT_STORY.md)

**Zero-runtime-dependency Node 24 + TypeScript reference engine (`v1.3.0`) & 4 Production Comment Outages Lab (`💥 Watch Naive Break` vs `🛡️ Run Fixed Engine`).**

> ### 5-Second Reader Answer · Why This Exists
> - **The Trap:** *"Boolean `is_deleted` + single keyword blacklist + `SELECT COUNT(*)` works on Day 1 — until real traffic hits."*
> - **What This Teaches:** *"Interactive simulation & reference TypeScript kernel for the 4 production incidents that break comment systems at scale."*
> - **Companion Pick:** Need a working minimal comment box for your Astro blog in 10 minutes? Use **[d1-anon-comments](https://github.com/Liyuk/d1-anon-comments)**. Learning or engineering high-concurrency moderation, cascade deletion & hot-thread architecture? **Use `comment-101-engine`.**

Lightweight self-hosted comment widgets (`Remark42`, `Artalk`, `Isso`, `Coral`) treat moderation as boolean flags or single word blacklists (with Coral's toxicity plugin tied to Jigsaw Perspective API, shutting down **December 31, 2026**), while OSS Trust & Safety suites (`ROOST Osprey/Coop`) ship six+ heavy infrastructure dependencies with zero comment/thread/POI domain primitives. Neither ships a verifiable outbox retracting deleted or overturned claims from downstream Search, Notification Previews, and AI Summaries / GEO citations.

`comment-101-engine` bridges the **comment data plane** and **governance control plane** in pure, testable TypeScript — featuring a **4 Production Comment Outages Lab** (`EN / 中文` toggle + `?lang=zh|en`) where every scenario contrasts **`💥 Watch Naive Break`** against **`🛡️ Run Fixed Engine`** with plain-language explanations, live simulation diffs, and direct links to the reusable TypeScript modules:

1. **Outage 1 · Boolean `deleted=true` & Keyword Regex Chaos** → [`src/governance/state-machine.ts`](./src/governance/state-machine.ts) & [`src/governance/risk.ts`](./src/governance/risk.ts)
2. **Outage 2 · Deleted Comment Ghosting Across 5 Read Surfaces (`4/5` leaked vs `0/5` leaked)** → [`src/pipeline/propagation.ts`](./src/pipeline/propagation.ts)
3. **Outage 3 · Viral Thread `500 → 1,200 QPS` `SELECT COUNT(*)` Lockup & Counter Drift (`p99 1,840 ms / -37` vs `500 → 1` query / `0` drift)** → [`src/runtime/hot-thread.ts`](./src/runtime/hot-thread.ts)
4. **Outage 4 · Early-Bird & Brigading Sort Gaming (`#9` buried vs `#1` Wilson + Trust)** → [`src/metrics/evaluation.ts`](./src/metrics/evaluation.ts) & [`src/runtime/hot-thread.ts`](./src/runtime/hot-thread.ts)

![4 Production Comment Outages Lab Workbench](./docs/screenshots/hero.webp)

---

## Core Capabilities

1. **Separated Domain & Storage Model (`src/domain/`)**
   - Strict entity separation across `CommentObject` (immutable revision history and decomposed `ProvenanceMetadata`, never binary `is_ai`), `CommentRelation` (target anchoring on `place`/`content`/`product`/`question`/`thread` with enforced `depth <= 1` and independent `replyToUserId`), `ModerationCase` (`lifecycle × visibility × riskTier × appealStatus`), `UserReaction`, `InteractionEvent`, and rebuildable sharded `CommentCounters`.
   - Write invariants enforce `idempotencyKey` retry deduplication and optimistic `expectedVersion` concurrency locks.
2. **Version-Checked Non-Boolean Moderation State Machine (`src/governance/state-machine.ts`)**
   - Explicit transitions across `submitted -> pre_screened -> pending_manual -> public | folded | author_only_shadow | hidden | deleted_by_user | removed_by_policy -> appealed -> reinstated | upheld`.
   - Rejects delayed async callbacks whose `expectedVersion` is older than the authoritative comment version, logging blocked attempts into `rejectedCallbacks`.
   - Evidence-backed merchant disputes open review cases (`visibility: 'merchant_disputed_visible'`) without hiding genuine negative reviews; stratified AI quality auditing samples across **all** outcome strata.
3. **Dual-Zone Risk Lexicons, Perspective-Free Adapters & Anti-Manipulation (`src/governance/risk.ts`)**
   - Partitioned `content_zone` and `comment_zone` lexicon tables with scoped expiring allowlists and spaced-obfuscation normalization (`V 信` / `wx_`), ensuring anti-fraud articles quoting scam scripts pass (`0%` false positives) while identical comment-zone lures are contained and genuine negative dining critiques stay `public`.
   - Pluggable `ModerationClassifier` interface (`RuleBasedClassifier`, `MockMLClassifier`, `BYOKModerationAdapter`) with zero dependency on Jigsaw Perspective API (sunsetting Dec 31, 2026).
   - Separate behavioral detectors for burst brigading spikes, 64-bit SimHash / 3-gram Jaccard near-duplicate clustering, and sockpuppet vote-rings.
4. **Hot-Thread Single-Flight Shield & 8-Shard Counters (`src/runtime/hot-thread.ts`)**
   - In-memory single-flight coalescing collapses concurrent viral reads (`500 -> 1` backend query), distributes reaction toggles across 8 shards with authoritative rebuild reconciliation, ranks threads via Wilson lower bound + time decay + evidence boost with composite `(sortScore, commentId)` cursor pagination, and trips a risk-tiered degradation circuit breaker under classifier outages.
5. **Transactional Outbox & 5-Projection Retraction Propagator (`src/pipeline/propagation.ts`)**
   - Monotonic `(objectVersion, seq)` outbox propagating edits, folds, retractions, deletions, and POI merges across **(1) Read Cache**, **(2) Sharded Counters**, **(3) Notification Previews**, **(4) Search/Vector Index**, and **(5) AI Summary & GEO Citation Store** — with per-consumer pause/flush controls and `auditZeroLeakage()`.

---

## Verified Adversarial Benchmark (`Seed = 20261214`)

Run `npm run bench` (or `npx comment-101-engine bench`) to reproduce deterministically on Node 24:

| Benchmark Suite | Verified Measurement (`Seed = 20261214`) | Invariant Status |
| --- | --- | --- |
| **500× Viral Hot-Thread Stampede** | `500` concurrent reads → **`1` backend query** (`99.8%` coalesced) · `p95 < 10 ms` | **PASS** |
| **8-Shard Counters & Cursor Pagination** | `120` writes (`20` idempotent dupes ignored), **`0` drift** · **`0` dupes / `0` skips** | **PASS** |
| **Stale-Callback & Edit/Delete Race Fuzz** | `50` delayed `v1` callbacks fired across `25` raced comments → **`50/50` rejected** | **0 Resurrections** |
| **Dual-Zone Lexicon & Anti-Manipulation** | `0/3` Content-Zone FP · `100%` Comment scam catch · `100%` genuine negatives kept · `6` vote-ring accounts quarantined (`18` votes stripped) | **PASS** |
| **5-Projection Outbox Retraction SLA** | `30` retraction ops (`435` deliveries) · `p95 < 0.05 ms` · `50` stale replays dropped | **0 Stale Leaks** |
| **Circuit Breaker & CES-Trap Guardrails** | Outage `OPEN`: `2` high-risk held, `1` low-risk bypassed · Gamed CES `+281.5%` blocked at `Stage 1/4` | **PASS** |

![5-Projection Retraction Outage Lab](./docs/screenshots/outage-cascade.webp)

![Viral Hot-Thread Lockup & Single-Flight Lab](./docs/screenshots/hot-thread.webp)

---

## Quick Start (Node >= 24)

### Use as an Adoptable TypeScript Engine or CLI

```ts
import { createSeededEngine, DualZoneLexiconEngine } from 'comment-101-engine';

const engine = await createSeededEngine();
const verdict = engine.lexicon.evaluate({
  body: '加我微信 wx_refund99',
  surface: 'comment_zone',
});
```

```bash
npx --yes comment-101-engine bench
npx --yes comment-101-engine eval --surface comment_zone --text "加我微信 wx_refund99"
```

### Local Repository Development

```bash
git clone https://github.com/Liyuk/comment-101-engine.git
cd comment-101-engine
npm ci
npm run check       # typecheck + build (dist/*.js + *.d.ts) + 18/18 tests + Seed=20261214 bench
npm run build:demo  # Compiles ESM modules to docs/lib/ + docs/data/seed-snapshot.json
npm pack --dry-run  # Verifies clean tarball contents (excludes docs/screenshots/ & tests/)
```

Serve the interactive workbench locally:

```bash
npx --yes http-server docs -p 4173
# Open http://127.0.0.1:4173/?tab=governance
```

---

## Who Should NOT Use This

- **Personal static blog (<100 comments/month)**: Use **[d1-anon-comments](https://github.com/Liyuk/d1-anon-comments)**, **Giscus**, **Isso**, or **Remark42**.
- **Zero-ops turnkey SMB SaaS widget**: Use **Hyvor Talk** or **FastComments**.
- **Full multi-category forum portal**: Use **Discourse**, **Flarum**, or **Lemmy**.
- **Enterprise EU DSA / UK OSA statutory compliance & 24/7 BPO ops**: Use **Checkstep**, **Alice**, or **ROOST Coop + Osprey**.
- **Multimodal video/audio ASR & CSAM media hashing**: Use **Deploy (Hive Moderation)** + **ROOST Coop**.

---

## Governance & Contributing

- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)
- [Dual-Zone Lexicon Issue Form](https://github.com/Liyuk/comment-101-engine/issues/new?template=lexicon-false-positive.yml) · [Bug Report](https://github.com/Liyuk/comment-101-engine/issues/new?template=bug-report.yml)

---

## License

MIT © 2026 [Liyuk](https://github.com/Liyuk)
