# Competitive Landscape: `comment-101-engine`

> Adapted from live competitive research and GitHub repository verification conducted on **2026-12-14**.

---

## 1. Core Thesis & Explicit Non-Goals

Across the five-part **Comment Systems 101** (*评论101*) series, a production comment system is treated not as a CRUD widget bolted beneath a blog post, but as a multi-role infrastructure layer simultaneously handling **user expression**, **community dialogue**, **verifiable decision evidence** (anchored to persistent entities such as `place_id`, `product_id`/SKU, or `question_id`), and **upstream data supply** for search, recommendations, AI summaries, and Generative Engine Optimization (GEO).

### Explicit Non-Goals
- **No universal composite engagement score (`CES`)**: Rejects collapsing likes, saves, comments, shares, and safety degradation into one number.
- **No vanity-volume optimization**: Rejects raw comment counts or dwell time as proof of user value—especially when an accurate negative review lowers short-term GMV while increasing consumer decision value.
- **No boolean `approved` or binary `is_ai` moderation**: Refuses to collapse governance state into a single flag or conflate AI-assisted phrasing with fake experience.
- **No silent merchant/creator censorship**: Merchants and content authors cannot rewrite others' reviews, erase audit logs, or unilaterally hide negative feedback.
- **No unconsented LLM training leakage**: Public visibility does not grant general-purpose model training rights (`trainingEligibility` is explicitly gated and retractable).
- **No unnecessary forum or enterprise-stack bloat**: Does not bundle a full multi-category forum monolith or require Kafka/Druid/ClickHouse/Scylla infrastructure just to preserve clean comment governance boundaries.

---

## 2. Competitor Comparison Matrix (Verified 2026-12-14)

All GitHub stars, licenses, languages, `pushed_at` timestamps, and commercial pricing tiers below were verified live on **2026-12-14**.

| Name & URL | License / Pricing | Verified 2026-12 Traction | Core Positioning | Architecture & Ops Friction | Privacy / Data Boundary | AI / Moderation Integration | Real Strengths | Real Limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Coral by Vox Media**<br>https://github.com/coralproject/talk | **Apache-2.0** (quote-based hosted) | **2,010★**, 374 forks; TypeScript; active (`2026-12-11`) | Newsroom commenting & moderation platform | Node/TS GraphQL + **MongoDB 8.0 + Redis 7.2** | First-party self-hosted; OIDC/SSO; GDPR + `dsaReport` | Multi-phase TS pipeline; **toxicity relies on Jigsaw Perspective API** | Non-boolean `GQLCOMMENT_STATUS`, embedded `revisions[]`, DSA reporting, Q&A tags | **Perspective API sunsets 2026-12-31**, breaking built-in toxicity; single-tenant `wordList` (no Content-vs-Comment dual lexicon); counts embedded on doc; no outbox retracting AI/search indexes |
| **Remark42**<br>https://github.com/umputun/remark42 | **MIT** / Free self-hosted | **5,663★**, 469 forks; Go; very active (`2026-12-14`) | Privacy-first single-binary comment engine | Single Go binary + embedded **BoltDB** (`bbolt`) | Zero ad trackers; keyed IP hash; GDPR delete | **None native**; honeypot + basic word filter; boolean flags (`PendingApproval`, `Deleted`) | Fast single-container deploy; multi-OAuth; RSS & JSON backups | **Boolean moderation flags** (no `moderation_cases` or appeals); BoltDB write contention under viral bursts; CVE-2026-145819 path traversal; no downstream outbox |
| **Artalk**<br>https://github.com/ArtalkJS/Artalk | **MIT** / Free self-hosted | **2,382★**, 214 forks; Go; very active (`2026-12-13`) | Lightweight Go + ~40 KB JS multi-site engine | Single Go binary + SQLite/MySQL/Postgres | Self-hosted; CAPTCHA; IP region display | Akismet, Aliyun/Tencent APIs, or flat `KeywordsChecker` | Tiny client; OpenAPI HTTP API; multi-site isolation; built-in admin sidebar | Flat booleans (`IsCollapsed`, `IsPending`) + direct `VoteUp`/`VoteDown` counters on `Comment`; **single keyword table**; no `moderation_cases`/appeals or retraction outbox |
| **Isso**<br>https://github.com/isso-comments/isso | **MIT** / Free self-hosted | **5,313★**, 466 forks; Python; maintained (`2026-12-08`) | Lightweight Python + SQLite Disqus alternative | Python WSGI/Docker + SQLite | Self-hosted SQLite; stores `remote_addr` & Bloom `voters` | **None native**; integer `mode` (`1=valid, 2=pending, 4=deleted`) | Minimal footprint; battle-tested for low-traffic blogs; Disqus/WP importers | SQLite write locks under concurrency; direct row counters; no AI/anti-fraud/bot detection, dual-zone lexicons, appeals, or downstream retraction |
| **Discourse**<br>https://github.com/discourse/discourse | **GPL-2.0** self-hosted / paid SaaS | **48,193★**, 9,065 forks; Ruby; active (`2026-12-14`) | Full community forum platform | Heavy Rails monolith + **Postgres + Redis + Sidekiq** (~4 GB RAM) | Self-hosted ownership; Trust Levels 0–4 | Mature `Reviewable` state machine + `dsa_statement_of_records` + Akismet | Industry-leading forum mod queue, Trust Levels, `tsvector` search | **Heavy forum monolith** (not an embeddable POI/SKU data plane); single-surface semantics; lacks Content-vs-Comment lexicons, `impression_id` attribution, and external AI/GEO retraction |
| **ROOST Osprey & Coop**<br>https://github.com/roostorg/osprey<br>https://github.com/roostorg/coop | **Apache-2.0** / Free OSS | **518★** (`osprey`, Python) + **156★** (`coop`, TS); active (`2026-12-14`) | Open-source Trust & Safety rules & review console | **Heavy T&S infra**: Kafka + Druid + S3 + Postgres + ClickHouse + HMA + Scylla + Redis | Self-hosted T&S data sovereignty | SML rule DSL + Python UDFs (Osprey); routing + human queues (Coop) | Proven at Discord/Bluesky scale for real-time abuse & NCMEC review workflows | **Not a comment engine**: zero comment/thread/reaction/POI schema, zero hot-thread caching or cursor pagination, zero Search/AI-summary retraction outbox; 6+ infra deps |
| **Hyvor Talk**<br>https://hyvor.com/talk | **Proprietary SaaS** (€5–€40/mo+) | Commercial EU privacy-first SaaS | Hosted ad-free comments, ratings & memberships | Single embed snippet; Frankfurt cloud | Zero ad trackers; EU data residency; GDPR | **FortGuard** ML spam (20 credits) + Akismet (10 credits) + shadow-ban | Turnkey EU SaaS; credit billing avoids raw-pageview penalties; WCAG-compliant | Closed-source lock-in; no dual Content/Comment lexicon isolation; no host Search/AI-summary/GEO retraction outbox |
| **FastComments**<br>https://fastcomments.com | **Proprietary SaaS** ($0.99/mo+ Flex; $5.99+ Creators; AI $20/1M tokens) | Commercial live-comment SaaS | Live commenting, chat, polls & event-driven AI agents | Async JS widget + REST/WebSocket; US/EU cloud | Functional cookies only; PII-fenced LLM context | Naive Bayes + LLM spam + ~450-word blacklist + **AI Agents** (Dry-Run, `Gaslight Detector`) | Closest 2026 commercial feature velocity: Dry Run, replay tests, tool allowlists, budget caps | Closed-source; **guidelines doc lacks built-in version history**; single per-tenant blacklist (no Content vs Comment zone split); no host Search/GEO retraction outbox |
| **Deploy (fka Hive Moderation)**<br>https://deploy.com | **Proprietary API** ($0.50/1k text; $3/1k visual) | Commercial multimodal AI moderation API | Stateless text/image/video/audio/deepfake classification | REST API; enterprise contracts for audio/CSAM | ISO 27001 / SOC 2 Type 2 | `DeployVLM`, `GLM-5.3-Flash`, `DeepSeek-V4.1-Flash`, OCR, Thorn CSAM | Best-in-class multimodal classification coverage in one API | **Stateless classifier only**: no comment entities, state machine/appeals, dual-zone routing, hot-thread cache, or retraction outbox |
| **Alice (fka ActiveFence) & Checkstep**<br>https://alice.io<br>https://www.checkstep.com | **Proprietary Enterprise SaaS** (ActiveFence ~$2k/mo+; custom) | Enterprise T&S leaders (rebranded Jan 2026 / £3M May 2026) | End-to-end T&S workflow orchestration & DSA/OSA compliance | Cloud SaaS / API + delegated media links | Enterprise DPAs; EU DSA Art. 17 & UK OSA filings | ActiveMind LLMs + Spectrum Labs toxicity (Alice); model-agnostic routing (Checkstep) | Built for statutory DSA/OSA filings, cross-platform threat intel, and red-teaming | Sales-gated enterprise pricing; **external T&S overlay only** — does not own comment storage, depth invariants, reaction sharding, or Search/GEO retraction |

### Adjacent Ecosystem Notes (2026-12)
- **Google Jigsaw Perspective API**: **Sunsetting December 31, 2026** (new quota closed Feb 2026; no official successor) — validating why toxicity screening must sit behind a swappable `ModerationClassifier` interface.
- **OpenAI Moderation API (`omni-moderation-latest`)**: Free standalone endpoint, but fixed global taxonomy cannot express dual-zone business boundaries or behavioral manipulation graphs.
- **Mastodon (`50,660★`) & Lemmy (`14,718★`)**: ActivityPub federation highlights why versioned retraction matters (Mastodon remote `Delete` permanently destroys objects and blocks appeal restoration, issue #37730, Feb 2026).
- **OpenWeb (fka Spot.IM)**: Entered temporary receivership proceedings in Oct 2026, underscoring why comment state and governance belong in inspectable self-owned infrastructure.

---

## 3. Whitespace & Implemented Differentiators in `comment-101-engine`

Between lightweight CRUD widgets (`Remark42`, `Artalk`, `Isso`, `Coral`) and heavy T&S infrastructure (`ROOST Osprey/Coop`, `Alice`, `Checkstep`), there was no lightweight, zero-dependency, runnable TypeScript reference engine unifying a **comment data plane** with a **governance & retraction control plane**.

`comment-101-engine` implements five concrete differentiators directly from this gap:

1. **Separated Domain Model & Optimistic Non-Boolean State Machine (`src/domain/`, `src/governance/state-machine.ts`)**: Strict separation of `CommentObject` (revisions + decomposed provenance), `CommentRelation` (`depth <= 1` + independent `replyToUserId`), `ModerationCase` (`lifecycle × visibility × riskTier × appealStatus`), `UserReaction`, `InteractionEvent`, and rebuildable `CommentCounters` — rejecting stale async callbacks via `expectedVersion`.
2. **Dual-Zone Surface Lexicon Engine & Perspective-Free Screening (`src/governance/risk.ts`)**: Partitioned `content_zone` and `comment_zone` rule tables with scoped expiring allowlists, spaced-obfuscation normalization, genuine negative review preservation, `ModerationClassifier` adapters (`RuleBased`, `MockML`, `BYOK`), and behavioral detectors (burst brigading, 64-bit SimHash / 3-gram Jaccard near-duplicates, and sockpuppet vote-rings).
3. **Hot-Thread Single-Flight Shield, 8-Shard Counters & Risk-Tiered Circuit Breaker (`src/runtime/hot-thread.ts`)**: Request coalescing collapsing `500` concurrent viral reads to `1` backend query, 8-shard reaction counters with `0` drift, Wilson + time-decay + evidence-quality ranking, stable composite `(sortScore, commentId)` pagination, and fail-closed high-risk / graceful low-risk degradation under classifier outages.
4. **Transactional Outbox & 5-Projection Retraction Propagator (`src/pipeline/propagation.ts`)**: Monotonic `(objectVersion, seq)` outbox guaranteeing `0` stale leaks across Read Cache, Sharded Counters, Notification Previews, Search/Vector Index, and AI Summary / GEO Citations.
5. **Adversarial Verification Harness & Interactive Workbench (`src/bench/`, `src/metrics/`, `docs/`)**: Deterministic `Seed = 20261214` suite proving `0` stale resurrections, `0` retraction leaks, and exposure-normalized North Star vs CES-trap guardrails live in Node 24 and GitHub Pages.

---

## 4. Who Should NOT Use `comment-101-engine`

| Requirement | Recommended Alternative | Why `comment-101-engine` Is the Wrong Tool |
| --- | --- | --- |
| **Personal static blog / <100 comments per month MVP** | **Giscus**, **Isso** (`5,313★`), **Remark42** (`5,663★`), or minimal D1 2-table setup | Dual-zone lexicons, 8-shard counters, and 5-projection outboxes add architectural machinery unnecessary for low-volume blogs. |
| **Zero-ops turnkey SMB SaaS widget** | **Hyvor Talk** (€5–€40/mo) or **FastComments** ($0.99+/mo) | Self-hosted engines require database hosting, backups, and operational moderation ownership. |
| **Full multi-category discussion forum with profiles & badges** | **Discourse** (`48,193★`), **Flarum** (`16,453★`), or **Lemmy** (`14,718★`) | `comment-101-engine` is an embeddable target-anchored data/governance engine, not a standalone forum portal. |
| **Regulated EU DSA / UK OSA statutory filings & 24/7 BPO ops** | **Checkstep**, **Alice**, or **ROOST Coop + Osprey** | Reference engines do not bundle 24/7 human BPO teams, cross-platform threat-intel feeds, or automated legal regulatory filings. |
| **Multimodal video/audio ASR & CSAM hash matching** | **Deploy (Hive Moderation)** + **ROOST Coop** (HMA hashing) | Specialized media frame extraction, audio ASR, and CSAM hash pipelines sit outside a text/entity comment engine. |
