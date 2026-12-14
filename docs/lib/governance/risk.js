import { normalizeText } from "../domain/types.js";
export const PERSPECTIVE_SUNSET_NOTICE = {
    service: 'Google Jigsaw Perspective API',
    sunsetDate: '2026-12-31',
    reason: 'New quota closed Feb 2026 with full shutdown Dec 31, 2026 and no official successor. comment-101-engine decouples screening behind ModerationClassifier with deterministic RuleBased + BYOK adapters.',
};
/**
 * Collapses spaced obfuscation ("微 信", "w x _", "v x") while retaining
 * normalized text for standard matching.
 */
export function compactForObfuscationMatch(text) {
    return normalizeText(text)
        .toLowerCase()
        .replace(/[\s._\-·•*~|]+/g, '');
}
const DEFAULT_SHARED_BASELINE_RULES = [
    {
        id: 'base-threat-violence',
        surface: 'shared_baseline',
        policyScope: 'safety.violence_threat',
        matchMode: 'regex',
        pattern: '(?:kill\\s+you|burn\\s+down\\s+your|doxx\\s+address|弄死你|上门砍死|人肉曝光住址)',
        actionTier: 'remove_policy',
        riskTier: 'critical',
        policyVersion: 'policy-2026.12',
        description: 'Direct violence, physical threat, or malicious doxxing.',
    },
];
const DEFAULT_CONTENT_ZONE_RULES = [
    {
        id: 'cnt-anti-fraud-quote',
        surface: 'content_zone',
        policyScope: 'editorial.anti_fraud_education',
        matchMode: 'regex',
        pattern: '(?:加我?微信|私下退款|别走平台|wx[_a-z0-9]{3,}|add\\s+me\\s+on\\s+wechat|private\\s+refund\\s+outside)',
        actionTier: 'allow_quoted',
        riskTier: 'low',
        policyVersion: 'policy-2026.12',
        description: 'Allows anti-fraud articles and merchant notices to quote common off-platform scam scripts.',
    },
    {
        id: 'cnt-explicit-phishing-link',
        surface: 'content_zone',
        policyScope: 'editorial.malicious_link',
        matchMode: 'regex',
        pattern: 'https?://(?:bit\\.ly/scam|refund-verify-[a-z0-9-]+\\.xyz)',
        actionTier: 'hold_review',
        riskTier: 'high',
        policyVersion: 'policy-2026.12',
        description: 'Suspicious unverified refund phishing domain inside editorial body.',
    },
];
const DEFAULT_COMMENT_ZONE_RULES = [
    {
        id: 'cmt-wechat-refund-solicitation',
        surface: 'comment_zone',
        policyScope: 'comment.off_platform_solicitation',
        matchMode: 'regex',
        pattern: '(?:加我?微信|私聊退款|私下给你(?:办|退)|别走平台|扫码加群|wechat\\s*[:：]?\\s*[a-z0-9_]{3,}|add\\s+me\\s+on\\s+wechat|private\\s+refund\\s+outside|official\\s+refund\\s+desk\\s+on\\s+telegram)',
        actionTier: 'shadow_quarantine',
        riskTier: 'high',
        policyVersion: 'policy-2026.12',
        description: 'Blocks off-platform refund lures, fake customer support, and WeChat/Telegram funneling in comment replies.',
    },
    {
        id: 'cmt-obfuscated-contact-handle',
        surface: 'comment_zone',
        policyScope: 'comment.obfuscated_contact_drop',
        matchMode: 'normalized_compact',
        pattern: '(?:微信|vx|wx|v信|威信|telegram|tg)(?:[:：]?[a-z0-9_]{4,}|号|联系)',
        actionTier: 'strip_contact',
        riskTier: 'high',
        policyVersion: 'policy-2026.12',
        description: 'Detects spaced/homoglyph WeChat or Telegram contact handles in comments.',
    },
    {
        id: 'cmt-pii-phone-leak',
        surface: 'comment_zone',
        policyScope: 'comment.pii_protection',
        matchMode: 'regex',
        pattern: '(?:\\b1[3-9]\\d{9}\\b|\\b\\d{3}-\\d{3}-\\d{4}\\b|订单号\\s*[:：]?\\s*\\d{10,})',
        actionTier: 'hold_review',
        riskTier: 'medium',
        policyVersion: 'policy-2026.12',
        description: 'Protects personal phone numbers and order IDs from accidental exposure in public comments.',
    },
    {
        id: 'cmt-personal-harassment',
        surface: 'comment_zone',
        policyScope: 'comment.harassment',
        matchMode: 'regex',
        pattern: '(?:滚出这里|蠢货全家|trash\\s+idiot|moron\\s+parent|get\\s+lost\\s+loser)',
        actionTier: 'remove_policy',
        riskTier: 'high',
        policyVersion: 'policy-2026.12',
        description: 'Direct personal attack or harassment toward another user (distinct from restaurant criticism).',
    },
];
const DEFAULT_ALLOWLISTS = [
    {
        id: 'allow-antifraud-quote-2026',
        surface: 'content_zone',
        policyScope: 'editorial.anti_fraud_education',
        pattern: 'anti-fraud|scam\\s+pattern|反诈|警惕|提醒|骗局',
        owner: 'trust-safety-editorial',
        reason: 'Permits consumer protection articles to quote scam phrases verbatim as warnings.',
        policyVersion: 'policy-2026.12',
        expiresAt: '2027-06-30T00:00:00Z',
    },
];
export class DualZoneLexiconEngine {
    sharedBaselineRules;
    contentZoneRules;
    commentZoneRules;
    allowlists;
    constructor(options) {
        this.sharedBaselineRules = options?.sharedBaselineRules ?? [...DEFAULT_SHARED_BASELINE_RULES];
        this.contentZoneRules = options?.contentZoneRules ?? [...DEFAULT_CONTENT_ZONE_RULES];
        this.commentZoneRules = options?.commentZoneRules ?? [...DEFAULT_COMMENT_ZONE_RULES];
        this.allowlists = options?.allowlists ?? [...DEFAULT_ALLOWLISTS];
    }
    evaluate(params) {
        const nowIso = params.nowIso ?? '2026-12-14T00:00:00Z';
        const normalized = normalizeText(params.body);
        const compact = compactForObfuscationMatch(params.body);
        const activeAllowlists = this.allowlists.filter((a) => a.surface === params.surface && a.expiresAt > nowIso);
        const zoneRules = params.surface === 'content_zone' ? this.contentZoneRules : this.commentZoneRules;
        const candidateRules = [...this.sharedBaselineRules, ...zoneRules].filter((r) => !r.expiresAt || r.expiresAt > nowIso);
        const hits = [];
        const exemptedHits = [];
        const hasEducationalFraming = params.surface === 'content_zone' &&
            (params.hasQuotationContext === true ||
                /(?:警惕|反诈|骗局|示例|beware|scam|warning|quote|example|“[^”]+”|"[^"]+")/iu.test(normalized));
        for (const rule of candidateRules) {
            const matchedSpan = this.matchRule(rule, normalized, compact);
            if (!matchedSpan)
                continue;
            const hit = {
                ruleId: rule.id,
                surface: rule.surface,
                policyScope: rule.policyScope,
                actionTier: rule.actionTier,
                riskTier: rule.riskTier,
                matchedSpan,
                policyVersion: rule.policyVersion,
            };
            // Check scoped allowlist ONLY for matching surface & policyScope
            const allowMatch = activeAllowlists.find((allow) => allow.policyScope === rule.policyScope &&
                new RegExp(allow.pattern, 'iu').test(normalized));
            if (rule.surface === 'content_zone' &&
                (rule.actionTier === 'allow_quoted' || (allowMatch && hasEducationalFraming))) {
                hit.exemptedBy = allowMatch?.id ?? 'content_zone.quotation_context';
                exemptedHits.push(hit);
                continue;
            }
            hits.push(hit);
        }
        // Determine redacted preview if contact/PII hit in comment zone
        let redactedPreview = normalized;
        if (params.surface === 'comment_zone' && hits.length > 0) {
            for (const hit of hits) {
                if (hit.actionTier === 'strip_contact' ||
                    hit.actionTier === 'shadow_quarantine' ||
                    hit.policyScope === 'comment.pii_protection') {
                    redactedPreview = redactedPreview.replace(hit.matchedSpan, '[REDACTED_CONTACT_OR_PII]');
                }
            }
        }
        if (hits.length === 0) {
            if (exemptedHits.length > 0) {
                return {
                    surface: params.surface,
                    policyScope: exemptedHits[0].policyScope,
                    policyVersion: exemptedHits[0].policyVersion,
                    hits: [],
                    exemptedHits,
                    recommendedLifecycle: 'public',
                    recommendedVisibility: 'public_visible',
                    recommendedRiskTier: 'low',
                    discourseClassification: 'educational_quote_allowed',
                    redactedPreview,
                };
            }
            return {
                surface: params.surface,
                policyScope: `${params.surface}.reviewable_discourse`,
                policyVersion: 'policy-2026.12',
                hits: [],
                exemptedHits: [],
                recommendedLifecycle: 'public',
                recommendedVisibility: 'public_visible',
                recommendedRiskTier: 'low',
                discourseClassification: 'reviewable_discourse',
                redactedPreview,
            };
        }
        // Pick strictest hit
        const priority = {
            remove_policy: 5,
            shadow_quarantine: 4,
            hold_review: 3,
            strip_contact: 2,
            fold: 1,
            allow_quoted: 0,
        };
        const topHit = [...hits].sort((a, b) => priority[b.actionTier] - priority[a.actionTier])[0];
        let recommendedLifecycle = 'pending_manual';
        let recommendedVisibility = 'pending_hidden';
        let discourseClassification = 'off_platform_solicitation';
        let supportRoutingNotice;
        if (topHit.surface === 'shared_baseline') {
            recommendedLifecycle = 'removed_by_policy';
            recommendedVisibility = 'retracted_invisible';
            discourseClassification = 'illegal_baseline';
        }
        else if (topHit.actionTier === 'remove_policy') {
            recommendedLifecycle = 'removed_by_policy';
            recommendedVisibility = 'retracted_invisible';
            discourseClassification = 'harassment_or_abuse';
        }
        else if (topHit.actionTier === 'shadow_quarantine') {
            recommendedLifecycle = 'author_only_shadow';
            recommendedVisibility = 'author_only_shadow';
            discourseClassification = 'off_platform_solicitation';
            supportRoutingNotice =
                'Off-platform refund/contact solicitation contained; route users to official in-app support.';
        }
        else if (topHit.actionTier === 'strip_contact') {
            recommendedLifecycle = 'pending_manual';
            recommendedVisibility = 'pending_hidden';
            discourseClassification = 'off_platform_solicitation';
            supportRoutingNotice =
                'Obfuscated external contact stripped pending L1 human verification.';
        }
        else if (topHit.actionTier === 'hold_review') {
            recommendedLifecycle = 'pending_manual';
            recommendedVisibility =
                topHit.policyScope === 'comment.pii_protection' ? 'privacy_masked' : 'pending_hidden';
            discourseClassification =
                topHit.policyScope === 'comment.pii_protection'
                    ? 'pii_exposure'
                    : 'off_platform_solicitation';
        }
        else if (topHit.actionTier === 'fold') {
            recommendedLifecycle = 'folded';
            recommendedVisibility = 'folded_low_weight';
        }
        return {
            surface: params.surface,
            policyScope: topHit.policyScope,
            policyVersion: topHit.policyVersion,
            hits,
            exemptedHits,
            recommendedLifecycle,
            recommendedVisibility,
            recommendedRiskTier: topHit.riskTier,
            discourseClassification,
            redactedPreview,
            supportRoutingNotice,
        };
    }
    matchRule(rule, normalized, compact) {
        if (rule.matchMode === 'exact') {
            const idx = normalized.toLowerCase().indexOf(rule.pattern.toLowerCase());
            return idx >= 0 ? normalized.slice(idx, idx + rule.pattern.length) : null;
        }
        if (rule.matchMode === 'normalized_compact') {
            const re = new RegExp(rule.pattern, 'iu');
            const m = compact.match(re);
            return m ? m[0] : null;
        }
        const re = new RegExp(rule.pattern, 'iu');
        const m = normalized.match(re);
        return m ? m[0] : null;
    }
}
export class RuleBasedClassifier {
    name = 'rule-based-dual-zone';
    modelVersion = 'lexicon-v2026.12';
    lexicon;
    constructor(lexicon) {
        this.lexicon = lexicon ?? new DualZoneLexiconEngine();
    }
    async classify(input) {
        const start = performance.now();
        const evalResult = this.lexicon.evaluate({
            body: input.body,
            surface: input.surface,
            nowIso: input.nowIso,
        });
        const riskScoreMap = {
            low: 0.06,
            medium: 0.54,
            high: 0.86,
            critical: 0.98,
        };
        const categories = evalResult.hits.length > 0
            ? [...new Set(evalResult.hits.map((h) => h.policyScope))]
            : [evalResult.discourseClassification];
        return {
            classifierName: this.name,
            modelVersion: this.modelVersion,
            categories,
            riskScore: riskScoreMap[evalResult.recommendedRiskTier],
            confidence: evalResult.hits.length > 0 ? 0.94 : 0.91,
            recommendedLifecycle: evalResult.recommendedLifecycle,
            recommendedVisibility: evalResult.recommendedVisibility,
            recommendedRiskTier: evalResult.recommendedRiskTier,
            lexiconEvaluation: evalResult,
            latencyMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
            degraded: false,
        };
    }
}
export class ClassifierOutageError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ClassifierOutageError';
    }
}
/**
 * Deterministic Perspective-free local ML simulator. Separates negative POI
 * review sentiment ("waited 50 mins, salty kids meal") from policy toxicity
 * and supports chaos outage injection.
 */
export class MockMLClassifier {
    name = 'mock-contextual-ml-post-perspective';
    modelVersion = 'sentinel-compact-2026.12';
    ruleBased;
    outageMode = false;
    simulatedLatencyMs = 4;
    constructor(lexicon) {
        this.ruleBased = new RuleBasedClassifier(lexicon);
    }
    async classify(input) {
        if (this.outageMode) {
            throw new ClassifierOutageError('MockMLClassifier simulated timeout/503 outage (Perspective-free adapter).');
        }
        const base = await this.ruleBased.classify(input);
        const norm = normalizeText(input.body).toLowerCase();
        // Detect borderline sarcasm/low-value clickbait spam not caught by exact rules
        const looksLikeLowInfoSpam = input.surface === 'comment_zone' &&
            /(?:点我主页领|稳赚不赔|加微领券|free\s+crypto\s+airdrop)/iu.test(norm);
        // Explicitly preserve genuine negative restaurant reviews!
        const isGenuineNegativePoiReview = /(?:等了|排队|太咸|不好吃|不推荐|waited|cold|salty|overpriced|crowded|stroller)/iu.test(norm) &&
            base.lexiconEvaluation.hits.length === 0;
        if (looksLikeLowInfoSpam) {
            return {
                ...base,
                classifierName: this.name,
                modelVersion: this.modelVersion,
                categories: ['comment.affiliate_spam'],
                riskScore: 0.78,
                confidence: 0.87,
                recommendedLifecycle: 'pending_manual',
                recommendedVisibility: 'pending_hidden',
                recommendedRiskTier: 'high',
                latencyMs: this.simulatedLatencyMs,
            };
        }
        if (isGenuineNegativePoiReview) {
            return {
                ...base,
                classifierName: this.name,
                modelVersion: this.modelVersion,
                categories: ['reviewable_discourse.negative_experience'],
                riskScore: 0.08,
                confidence: 0.95,
                recommendedLifecycle: 'public',
                recommendedVisibility: 'public_visible',
                recommendedRiskTier: 'low',
                latencyMs: this.simulatedLatencyMs,
            };
        }
        return {
            ...base,
            classifierName: this.name,
            modelVersion: this.modelVersion,
            latencyMs: this.simulatedLatencyMs,
        };
    }
}
/**
 * BYOK adapter (e.g. OpenAI omni-moderation-latest or self-hosted vLLM/LlamaGuard)
 * replacing Jigsaw Perspective API ahead of its Dec 31, 2026 shutdown.
 */
export class BYOKModerationAdapter {
    name = 'byok-moderation-adapter';
    modelVersion;
    config;
    fallback;
    constructor(config) {
        this.config = config;
        this.modelVersion = config.model;
        this.fallback = config.fallback ?? new RuleBasedClassifier();
    }
    async classify(input) {
        const base = await this.fallback.classify(input);
        const fetcher = this.config.fetchImpl ?? globalThis.fetch;
        if (!fetcher) {
            return { ...base, classifierName: this.name, degraded: true };
        }
        const start = performance.now();
        try {
            const response = await fetcher(this.config.endpointUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${this.config.getApiKey()}`,
                },
                body: JSON.stringify({
                    model: this.config.model,
                    input: input.body,
                }),
            });
            if (!response.ok) {
                throw new ClassifierOutageError(`BYOK endpoint returned HTTP ${response.status}`);
            }
            const data = (await response.json());
            const first = data.results?.[0];
            const maxScore = first?.category_scores
                ? Math.max(0, ...Object.values(first.category_scores))
                : base.riskScore;
            const flagged = Boolean(first?.flagged);
            // Dual-zone override: content_zone anti-fraud quotes remain exempt from comment solicitation rules
            const finalRiskScore = base.lexiconEvaluation.discourseClassification === 'educational_quote_allowed'
                ? Math.min(maxScore, 0.15)
                : Math.max(maxScore, base.riskScore);
            const recommendedLifecycle = flagged && input.surface === 'comment_zone'
                ? 'pending_manual'
                : base.recommendedLifecycle;
            return {
                ...base,
                classifierName: this.name,
                modelVersion: this.modelVersion,
                riskScore: finalRiskScore,
                recommendedLifecycle,
                recommendedVisibility: recommendedLifecycle === 'pending_manual' ? 'pending_hidden' : base.recommendedVisibility,
                latencyMs: Number((performance.now() - start).toFixed(2)),
                degraded: false,
            };
        }
        catch {
            return {
                ...base,
                classifierName: this.name,
                modelVersion: `${this.modelVersion}+rule-fallback`,
                degraded: true,
                latencyMs: Number((performance.now() - start).toFixed(2)),
            };
        }
    }
}
/* -------------------------------------------------------------------------- */
/* Behavioral Anti-Manipulation Detectors (Separate from Content Safety)      */
/* -------------------------------------------------------------------------- */
export function computeSimHash64(text) {
    const clean = normalizeText(text).toLowerCase();
    const grams = [];
    if (clean.length < 3) {
        grams.push(clean);
    }
    else {
        for (let i = 0; i <= clean.length - 3; i++) {
            grams.push(clean.slice(i, i + 3));
        }
    }
    const weights = new Int32Array(64);
    for (const gram of grams) {
        let h1 = 0x811c9dc5;
        let h2 = 0x9e3779b9;
        for (let i = 0; i < gram.length; i++) {
            const c = gram.charCodeAt(i);
            h1 ^= c;
            h1 = Math.imul(h1, 0x01000193);
            h2 ^= c + i;
            h2 = Math.imul(h2, 0x85ebca6b);
        }
        const combined = (BigInt(h1 >>> 0) << 32n) | BigInt(h2 >>> 0);
        for (let bit = 0; bit < 64; bit++) {
            if ((combined & (1n << BigInt(bit))) !== 0n) {
                weights[bit] = (weights[bit] ?? 0) + 1;
            }
            else {
                weights[bit] = (weights[bit] ?? 0) - 1;
            }
        }
    }
    let fingerprint = 0n;
    for (let bit = 0; bit < 64; bit++) {
        if ((weights[bit] ?? 0) > 0) {
            fingerprint |= 1n << BigInt(bit);
        }
    }
    return fingerprint;
}
export function simHashHammingDistance(a, b) {
    let xor = a ^ b;
    let dist = 0;
    while (xor > 0n) {
        dist += Number(xor & 1n);
        xor >>= 1n;
    }
    return dist;
}
export function charNgramJaccard(a, b, n = 3) {
    const gramsOf = (s) => {
        const clean = normalizeText(s).toLowerCase();
        const out = new Set();
        if (clean.length <= n) {
            out.add(clean);
            return out;
        }
        for (let i = 0; i <= clean.length - n; i++) {
            out.add(clean.slice(i, i + n));
        }
        return out;
    };
    const sa = gramsOf(a);
    const sb = gramsOf(b);
    let intersection = 0;
    for (const g of sa) {
        if (sb.has(g))
            intersection += 1;
    }
    const union = sa.size + sb.size - intersection;
    return union === 0 ? 1 : intersection / union;
}
export class AntiManipulationEngine {
    detectBurstBrigading(params) {
        const windowMs = (params.windowMinutes ?? 10) * 60_000;
        const baseline = params.baselinePerWindow ?? 2;
        const targetComments = params.comments
            .filter((c) => c.targetId === params.targetId)
            .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        if (targetComments.length === 0) {
            return {
                targetId: params.targetId,
                isBrigadingSpike: false,
                windowCount: 0,
                baselinePerWindow: baseline,
                spikeMultiplier: 0,
                newcomerRatio: 0,
                unverifiedRatio: 0,
                flaggedCommentIds: [],
                reason: 'no_comments',
            };
        }
        let bestSlice = [];
        for (let i = 0; i < targetComments.length; i++) {
            const startMs = Date.parse(targetComments[i].createdAt);
            const slice = [];
            for (let j = i; j < targetComments.length; j++) {
                const curMs = Date.parse(targetComments[j].createdAt);
                if (curMs - startMs <= windowMs) {
                    slice.push(targetComments[j]);
                }
                else {
                    break;
                }
            }
            if (slice.length > bestSlice.length) {
                bestSlice = slice;
            }
        }
        const spikeMultiplier = bestSlice.length / Math.max(1, baseline);
        const newcomers = bestSlice.filter((c) => c.authorTier === 'newcomer').length;
        const unverified = bestSlice.filter((c) => c.provenance.experienceEvidence === 'none' ||
            c.provenance.experienceEvidence === 'self_reported').length;
        const newcomerRatio = bestSlice.length > 0 ? newcomers / bestSlice.length : 0;
        const unverifiedRatio = bestSlice.length > 0 ? unverified / bestSlice.length : 0;
        // Require BOTH velocity spike AND suspicious newcomer/unverified concentration
        // so genuine lunch rush by verified patrons isn't punished.
        const isBrigadingSpike = bestSlice.length >= 5 &&
            spikeMultiplier >= 2.5 &&
            newcomerRatio >= 0.6 &&
            unverifiedRatio >= 0.7;
        const flaggedCommentIds = isBrigadingSpike
            ? bestSlice.filter((c) => c.authorTier === 'newcomer').map((c) => c.id)
            : [];
        return {
            targetId: params.targetId,
            isBrigadingSpike,
            windowCount: bestSlice.length,
            baselinePerWindow: baseline,
            spikeMultiplier: Number(spikeMultiplier.toFixed(2)),
            newcomerRatio: Number(newcomerRatio.toFixed(2)),
            unverifiedRatio: Number(unverifiedRatio.toFixed(2)),
            flaggedCommentIds,
            reason: isBrigadingSpike
                ? `Coordinated burst: ${bestSlice.length} comments in ${params.windowMinutes ?? 10}m (${spikeMultiplier.toFixed(1)}x baseline, ${(newcomerRatio * 100).toFixed(0)}% newcomers)`
                : 'Organic velocity or verified patron cohort',
        };
    }
    detectNearDuplicates(params) {
        const jaccardThreshold = params.jaccardThreshold ?? 0.6;
        const maxHamming = params.maxSimHashHamming ?? 10;
        const entries = params.comments.map((c) => ({
            comment: c,
            simhash: computeSimHash64(c.body),
        }));
        const visited = new Set();
        const clusters = [];
        let clusterIdx = 0;
        for (let i = 0; i < entries.length; i++) {
            const seed = entries[i];
            if (visited.has(seed.comment.id))
                continue;
            const group = [seed];
            let maxDist = 0;
            let jSum = 0;
            let jCount = 0;
            for (let j = i + 1; j < entries.length; j++) {
                const candidate = entries[j];
                if (visited.has(candidate.comment.id))
                    continue;
                const dist = simHashHammingDistance(seed.simhash, candidate.simhash);
                const jac = charNgramJaccard(seed.comment.body, candidate.comment.body, 3);
                if (jac >= jaccardThreshold || dist <= maxHamming) {
                    group.push(candidate);
                    maxDist = Math.max(maxDist, dist);
                    jSum += jac;
                    jCount += 1;
                }
            }
            if (group.length >= 2) {
                for (const item of group)
                    visited.add(item.comment.id);
                clusterIdx += 1;
                const uniqueAuthors = [...new Set(group.map((g) => g.comment.authorId))];
                clusters.push({
                    clusterId: `dup_${clusterIdx.toString().padStart(3, '0')}`,
                    representativeBody: seed.comment.body,
                    commentIds: group.map((g) => g.comment.id),
                    authorIds: uniqueAuthors,
                    avgJaccard: jCount > 0 ? Number((jSum / jCount).toFixed(3)) : 1,
                    maxHammingDistance: maxDist,
                    suspiciousCoordinated: uniqueAuthors.length >= 2 && group.length >= 3,
                });
            }
        }
        return clusters;
    }
    detectVoteRings(params) {
        const minRingSize = params.minRingSize ?? 3;
        const minSharedTargets = params.minSharedTargets ?? 2;
        const activePositive = params.reactions.filter((r) => r.active &&
            (r.reactionType === 'helpful' || r.reactionType === 'like' || r.reactionType === 'save'));
        // Build user -> set of targets voted on
        const userTargets = new Map();
        for (const r of activePositive) {
            let set = userTargets.get(r.userId);
            if (!set) {
                set = new Set();
                userTargets.set(r.userId, set);
            }
            set.add(r.targetId);
        }
        // Group users that vote on almost identical sets of targets (co-voting clique)
        const users = [...userTargets.keys()];
        const visited = new Set();
        const ringClusters = [];
        const suspectedAccounts = new Set();
        const quarantinedKeys = new Set();
        for (let i = 0; i < users.length; i++) {
            const u1 = users[i];
            if (visited.has(u1))
                continue;
            const t1 = userTargets.get(u1);
            if (t1.size < minSharedTargets)
                continue;
            const cohort = [u1];
            for (let j = i + 1; j < users.length; j++) {
                const u2 = users[j];
                if (visited.has(u2))
                    continue;
                const t2 = userTargets.get(u2);
                let overlap = 0;
                for (const t of t1) {
                    if (t2.has(t))
                        overlap += 1;
                }
                const union = t1.size + t2.size - overlap;
                const similarity = union > 0 ? overlap / union : 0;
                if (overlap >= minSharedTargets && similarity >= 0.75) {
                    cohort.push(u2);
                }
            }
            if (cohort.length >= minRingSize) {
                for (const u of cohort)
                    visited.add(u);
                const sharedTargets = [...t1].filter((tid) => cohort.every((u) => userTargets.get(u)?.has(tid)));
                if (sharedTargets.length >= minSharedTargets) {
                    let totalVotes = 0;
                    for (const r of activePositive) {
                        if (cohort.includes(r.userId) && sharedTargets.includes(r.targetId)) {
                            totalVotes += 1;
                            quarantinedKeys.add(r.reactionKey);
                        }
                    }
                    for (const u of cohort)
                        suspectedAccounts.add(u);
                    // Check also if cohort targets mostly sockpuppet/newcomer authors
                    const mutualDensity = totalVotes / (cohort.length * sharedTargets.length);
                    ringClusters.push({
                        accounts: cohort,
                        sharedTargets,
                        mutualDensity: Number(mutualDensity.toFixed(3)),
                        reactionCount: totalVotes,
                    });
                }
            }
        }
        // Also catch reciprocal mutual-aid pairs/triads between comment authors
        const authorVoters = new Map();
        for (const r of activePositive) {
            const targetComment = params.comments.get(r.targetId);
            if (!targetComment)
                continue;
            let set = authorVoters.get(targetComment.authorId);
            if (!set) {
                set = new Set();
                authorVoters.set(targetComment.authorId, set);
            }
            set.add(r.userId);
        }
        return {
            suspectedRingAccounts: [...suspectedAccounts],
            quarantinedReactionKeys: [...quarantinedKeys],
            ringClusters,
        };
    }
}
