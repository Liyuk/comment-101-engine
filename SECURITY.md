# Security Policy

## Scope

`comment-101-engine` is a zero-runtime-dependency Node 24 + TypeScript reference engine and in-memory failure-mode workbench for comment governance, dual-zone risk lexicons, optimistic-locked moderation state machines, and 5-projection retraction propagation.

Because this repository runs on in-memory simulated storage (`DomainStore`) and includes deterministic synthetic fixtures (`Seed = 20261214`), security-relevant issues typically fall into one of the following categories:

1. **Moderation State-Machine Bypass / Stale-Version Resurrection**: Any path where a stale async callback, edit/delete race, or appeal transition restores retracted/removed content or bypasses `expectedVersion`.
2. **Cross-Projection Retraction Leakage**: Cases where deleted, edited, or policy-removed comments remain visible in `read_cache`, `sharded_counters`, `notification_previews`, `search_vector_index`, or `ai_summary_citations` after propagation.
3. **Dual-Zone Lexicon Evasion or Contact-Obfuscation Bypass**: Obfuscated off-platform solicitation, phishing links, or PII leaks bypassing `comment_zone` normalization (`compactForObfuscationMatch`), or `content_zone` allowlist patterns leaking into `comment_zone`.
4. **Workbench / Demo XSS**: Unescaped rendering in `docs/app.js` when displaying user-supplied comment bodies, author names, or audit metadata.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities or active moderation bypass exploits.

- **Preferred**: Report privately via [GitHub Security Advisories](https://github.com/Liyuk/comment-101-engine/security/advisories/new).
- **Non-sensitive lexicon false positives**: Use the [Lexicon False Positive / Evasion form](https://github.com/Liyuk/comment-101-engine/issues/new?template=lexicon-false-positive.yml) with sanitized synthetic examples (never paste real user PII, phone numbers, or private order IDs).

## Supported Versions

| Version | Supported | Notes |
| --- | --- | --- |
| `1.2.x` | Yes | Current release (`dist/` + `bin/` + Systems Engineering Blueprint workbench) |
| `1.1.x` | Security fixes only | Upgrade to `1.2.x` recommended |
| `< 1.1.0` | No | Unsupported |
