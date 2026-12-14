export const MODERATION_LIFECYCLES = [
    'submitted',
    'pre_screened',
    'pending_manual',
    'public',
    'folded',
    'author_only_shadow',
    'hidden',
    'deleted_by_user',
    'removed_by_policy',
    'appealed',
    'reinstated',
    'upheld',
];
export function normalizeText(text) {
    // Normalize NFKC (collapses full-width ASCII / compatibility variants) and zero-width chars
    return text
        .normalize('NFKC')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}
export function computeContentHash(input) {
    // Deterministic 64-bit FNV-1a dual-lane digest (browser + Node identical, zero crypto dependency)
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
        const code = input.charCodeAt(i);
        h1 ^= code;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= code + ((i + 1) & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
    const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
    return `fnv64:${p1}${p2}`;
}
export function isPubliclySearchable(c) {
    if (c.visibility === 'public_visible' ||
        c.visibility === 'merchant_disputed_visible') {
        return (c.lifecycle === 'public' ||
            c.lifecycle === 'reinstated');
    }
    return false;
}
export function isVisibleInThreadList(c, viewerId, authorId) {
    if (c.visibility === 'retracted_invisible' || c.visibility === 'pending_hidden') {
        return false;
    }
    if (c.visibility === 'author_only_shadow') {
        return Boolean(viewerId && authorId && viewerId === authorId);
    }
    return (c.visibility === 'public_visible' ||
        c.visibility === 'folded_low_weight' ||
        c.visibility === 'merchant_disputed_visible' ||
        c.visibility === 'privacy_masked');
}
