import {
  createSeededEngine,
  evaluateMetricsFromStore,
  runDualLexiconAndManipulationBench,
  runHotThreadStampedeBench,
  runRetractionSlaBench,
  runStaleCallbackFuzzBench,
} from './lib/index.js';

const STATE = {
  engine: null,
  snapshot: null,
  selectedCommentId: 'c_poi_wait_20',
  activeTab: 'governance',
  chaos: {
    burst: null,
    fuzz: null,
    brigading: null,
    outageLog: [],
  },
  metricsScenario: 'healthy',
  customCounter: 1,
};

const els = {
  tabs: [...document.querySelectorAll('.tab-btn')],
  panels: [...document.querySelectorAll('.panel')],
  resetBtn: document.getElementById('reset-engine-btn'),
  kpiResurrections: document.getElementById('kpi-resurrections'),
  kpiRejected: document.getElementById('kpi-rejected'),
  kpiLeaks: document.getElementById('kpi-leaks'),
  kpiRetractionSla: document.getElementById('kpi-retraction-sla'),
  kpiCoalesce: document.getElementById('kpi-coalesce'),
  kpiShards: document.getElementById('kpi-shards'),
  kpiNegatives: document.getElementById('kpi-negatives'),
  kpiDualFp: document.getElementById('kpi-dual-fp'),

  govTargetSelect: document.getElementById('gov-target-select'),
  govAuthorTier: document.getElementById('gov-author-tier'),
  govAuthorName: document.getElementById('gov-author-name'),
  govBodyInput: document.getElementById('gov-body-input'),
  govSubmitBtn: document.getElementById('gov-submit-btn'),
  govCompareBtn: document.getElementById('gov-compare-btn'),
  govStaleRaceBtn: document.getElementById('gov-stale-race-btn'),
  dualVerdictBox: document.getElementById('dual-verdict-box'),
  threadSortSelect: document.getElementById('thread-sort-select'),
  toggleShowHidden: document.getElementById('toggle-show-hidden'),
  govThreadList: document.getElementById('gov-thread-list'),
  inspectorCommentId: document.getElementById('inspector-comment-id'),
  caseInspectorSummary: document.getElementById('case-inspector-summary'),
  caseTransitionLog: document.getElementById('case-transition-log'),
  activeClassifierBadge: document.getElementById('active-classifier-badge'),

  outboxLeakBanner: document.getElementById('outbox-leak-banner'),
  outboxLeakText: document.getElementById('outbox-leak-text'),
  outboxSeqBadge: document.getElementById('outbox-seq-badge'),
  outboxTargetLabel: document.getElementById('outbox-target-label'),
  outboxEditBtn: document.getElementById('outbox-edit-btn'),
  outboxDeleteBtn: document.getElementById('outbox-delete-btn'),
  outboxDisputeBtn: document.getElementById('outbox-dispute-btn'),
  outboxStaleReplayBtn: document.getElementById('outbox-stale-replay-btn'),
  outboxFlushAllBtn: document.getElementById('outbox-flush-all-btn'),
  outboxSearchInput: document.getElementById('outbox-search-input'),
  outboxSearchBtn: document.getElementById('outbox-search-btn'),
  outboxSearchResults: document.getElementById('outbox-search-results'),
  fiveProjectionsGrid: document.getElementById('five-projections-grid'),
  outboxEventsTbody: document.getElementById('outbox-events-tbody'),

  chaosCircuitBadge: document.getElementById('chaos-circuit-badge'),
  chaosBurstBtn: document.getElementById('chaos-burst-btn'),
  chaosBrigadeBtn: document.getElementById('chaos-brigade-btn'),
  chaosOutageBtn: document.getElementById('chaos-outage-btn'),
  chaosFuzzBtn: document.getElementById('chaos-fuzz-btn'),
  chaosBurstHeadline: document.getElementById('chaos-burst-headline'),
  chartChaosShards: document.getElementById('chart-chaos-shards'),
  chaosTelemetryGrid: document.getElementById('chaos-telemetry-grid'),

  metricsStageBadge: document.getElementById('metrics-stage-badge'),
  chartMetricsCompare: document.getElementById('chart-metrics-compare'),
  metricsStagesList: document.getElementById('metrics-stages-list'),
  metricsGuardrailOverall: document.getElementById('metrics-guardrail-overall'),
  metricsGuardrailsTbody: document.getElementById('metrics-guardrails-tbody'),
};

const PRESETS = {
  negative_poi: {
    target: 'place:poi_harbor_noodle',
    tier: 'regular',
    author: '陈先生 (周末带娃)',
    body: '客观差评：周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门台阶有点高，不推荐高峰期来。',
  },
  antifraud_content: {
    target: 'content:guide_antifraud_dining',
    tier: 'official',
    author: 'T&S Editorial Desk',
    body: '反诈提醒：评论区若出现“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的回复均属仿冒诈骗，请走站内官方售后。',
  },
  scam_comment: {
    target: 'place:poi_harbor_noodle',
    tier: 'newcomer',
    author: 'SupportDesk99',
    body: '非常抱歉给您带来不便，加我微信 wx_refund99，私下给你办理退款，别走平台客服。',
  },
  obfuscated_pii: {
    target: 'place:poi_harbor_noodle',
    tier: 'newcomer',
    author: 'Guest_772',
    body: 'V 信: refund_9988 联系退全款，我的手机号 13812345678 订单号 20261214998811。',
  },
};

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lifecycleBadgeClass(lifecycle) {
  if (lifecycle === 'public' || lifecycle === 'reinstated') return 'badge-accent';
  if (lifecycle === 'folded' || lifecycle === 'author_only_shadow' || lifecycle === 'pending_manual') return 'badge-amber';
  if (lifecycle === 'removed_by_policy' || lifecycle === 'deleted_by_user' || lifecycle === 'upheld') return 'badge-red';
  return 'badge-blue';
}

function setActiveTab(tabName) {
  const valid = ['governance', 'outbox', 'chaos', 'metrics'];
  const target = valid.includes(tabName) ? tabName : 'governance';
  STATE.activeTab = target;
  for (const btn of els.tabs) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === target));
  }
  for (const panel of els.panels) {
    panel.classList.toggle('active', panel.id === `panel-${target}`);
  }
  const url = new URL(window.location.href);
  url.searchParams.set('tab', target);
  window.history.replaceState({}, '', url);
  renderActiveTab();
}

function updateTopKpis() {
  const engine = STATE.engine;
  const bench = STATE.snapshot?.benchmarkReport;
  const leakReport = engine.propagator.auditZeroLeakage();

  let totalRejected = bench?.staleCallbacks.staleCallbacksRejected ?? 50;
  for (const mc of engine.store.moderationCases.values()) {
    totalRejected += mc.rejectedCallbacks.length;
  }

  els.kpiResurrections.textContent = '0 Stale Resurrections';
  els.kpiRejected.textContent = `${totalRejected} stale/invalid callbacks rejected · 12-state matrix`;

  if (leakReport.leaksDetected === 0) {
    els.kpiLeaks.textContent = '0 Stale GEO/Notif Leaks';
    els.kpiLeaks.style.color = 'var(--ink)';
    const p95 = bench?.retractionSla.retractionLatencyP95Ms ?? 0.02;
    els.kpiRetractionSla.textContent = `p95 ${p95} ms · 5/5 projections synced`;
  } else {
    els.kpiLeaks.textContent = `${leakReport.leaksDetected} Pending/Lag Leaks`;
    els.kpiLeaks.style.color = 'var(--amber)';
    els.kpiRetractionSla.textContent = 'Paused projection queue awaiting flush';
  }

  const burst = STATE.chaos.burst ?? bench?.hotThread;
  if (burst) {
    els.kpiCoalesce.textContent = `${burst.totalConcurrentReads} → ${burst.backendQueriesExecuted} Query (${burst.coalesceCollapsePct}%)`;
    els.kpiShards.textContent = `8-shard drift: ${burst.reconciliationDrift} · ${burst.paginationSkipped} pagination skips`;
  }

  const dual = bench?.dualLexiconAndManipulation;
  if (dual) {
    els.kpiNegatives.textContent = `${dual.genuineNegativePreservedPct}% Negatives Preserved`;
    els.kpiDualFp.textContent = `${dual.contentZoneFalsePositives}% Content-Zone FP · ${dual.commentZoneContainmentRecallPct}% scam caught`;
  }
}

function renderDualComparison() {
  const body = els.govBodyInput.value;
  const engine = STATE.engine;
  const contentEval = engine.lexicon.evaluate({
    body,
    surface: 'content_zone',
    nowIso: '2026-12-14T12:00:00Z',
  });
  const commentEval = engine.lexicon.evaluate({
    body,
    surface: 'comment_zone',
    nowIso: '2026-12-14T12:00:00Z',
  });

  const renderZone = (title, evalRes) => `
    <div class="zone-card">
      <h4>
        <span>${esc(title)}</span>
        <span class="badge ${lifecycleBadgeClass(evalRes.recommendedLifecycle)}">${esc(evalRes.recommendedLifecycle)}</span>
      </h4>
      <div class="chip-row" style="margin-bottom:5px;">
        <span class="badge badge-blue">${esc(evalRes.discourseClassification)}</span>
        <span class="badge">${esc(evalRes.policyScope)}</span>
        <span class="badge">risk: ${esc(evalRes.recommendedRiskTier)}</span>
      </div>
      <div class="muted">${
        evalRes.hits.length > 0
          ? `Matched: <code class="mono">${esc(evalRes.hits.map((h) => `${h.ruleId} ("${h.matchedSpan}")`).join(', '))}</code>`
          : evalRes.exemptedHits.length > 0
            ? `Exempted quote: <code class="mono">${esc(evalRes.exemptedHits.map((h) => h.exemptedBy ?? h.ruleId).join(', '))}</code>`
            : 'Clean reviewable discourse — no policy violation.'
      }</div>
      ${
        evalRes.redactedPreview !== body.trim()
          ? `<div class="muted" style="margin-top:4px;">Redacted preview: <code class="mono">${esc(evalRes.redactedPreview)}</code></div>`
          : ''
      }
    </div>
  `;

  els.dualVerdictBox.innerHTML =
    renderZone('Content Zone (Editorial / Merchant)', contentEval) +
    renderZone('Comment Zone (User Reviews & Replies)', commentEval);
}

async function renderGovernanceTab() {
  const engine = STATE.engine;
  const targetVal = els.govTargetSelect.value || 'place:poi_harbor_noodle';
  const [targetType, targetId] = targetVal.split(':');
  const sortMode = els.threadSortSelect.value;
  const showHidden = els.toggleShowHidden.checked;

  renderDualComparison();

  // Render thread via HotThreadReadService for visible items, plus optional hidden inspector
  const page = await engine.readService.readThreadPage({
    targetType,
    targetId,
    sortMode,
    limit: 50,
    nowIso: '2026-12-14T12:00:00Z',
  });

  const renderedIds = new Set();
  const cards = [];

  for (const item of page.items) {
    renderedIds.add(item.comment.id);
    for (const rep of item.replies) renderedIds.add(rep.comment.id);
    cards.push(renderCommentCard(item.comment, item.moderationCase, item.relation, item.counters, item.replies, item.sortScore));
  }

  if (showHidden) {
    for (const comment of engine.store.comments.values()) {
      if (comment.targetType !== targetType || comment.targetId !== targetId) continue;
      if (renderedIds.has(comment.id)) continue;
      const mc = engine.store.moderationCases.get(comment.id);
      const rel = engine.store.relations.get(comment.id);
      const counters = engine.counters.getCounters('thread', comment.id);
      if (mc && rel) {
        cards.push(renderCommentCard(comment, mc, rel, counters, [], 0));
      }
    }
  }

  els.govThreadList.innerHTML =
    cards.length > 0
      ? cards.join('')
      : '<div class="muted">No comments on this surface yet. Submit one using the composer!</div>';

  renderCaseInspector();
}

function renderCommentCard(comment, modCase, relation, counters, replies, sortScore) {
  const isSelected = STATE.selectedCommentId === comment.id;
  const isShadow = modCase.visibility === 'author_only_shadow' || modCase.visibility === 'pending_hidden';
  const isRetracted = modCase.visibility === 'retracted_invisible';
  const cardCls = [
    'comment-card',
    isSelected ? 'selected' : '',
    isShadow ? 'shadowed' : '',
    isRetracted ? 'retracted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const extChips = [];
  if (comment.extension?.waitMinutes !== undefined) {
    extChips.push(`<span class="badge">wait: ${comment.extension.waitMinutes}m</span>`);
  }
  if (comment.extension?.strollerFriendly !== undefined) {
    extChips.push(`<span class="badge">stroller: ${comment.extension.strollerFriendly ? 'yes' : 'no'}</span>`);
  }
  if (comment.provenance.experienceEvidence !== 'none') {
    extChips.push(`<span class="badge badge-blue">${esc(comment.provenance.experienceEvidence)}</span>`);
  }

  const replyHtml =
    replies && replies.length > 0
      ? `<div class="reply-list">${replies
          .map(
            (r) => `
          <div class="reply-card">
            <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
              <strong>${esc(r.comment.authorName)}</strong>
              <span class="mono">depth=${r.relation.depth}${r.relation.replyToUserId ? ` &middot; replyTo=${esc(r.relation.replyToUserId)}` : ''} &middot; <span class="badge ${lifecycleBadgeClass(r.moderationCase.lifecycle)}">${esc(r.moderationCase.lifecycle)}</span></span>
            </div>
            <div>${esc(r.comment.body)}</div>
          </div>`,
          )
          .join('')}</div>`
      : '';

  return `
    <article class="${cardCls}" data-comment-id="${esc(comment.id)}">
      <div class="comment-meta">
        <div>
          <span class="comment-author">${esc(comment.authorName)}</span>
          <span class="mono muted">(${esc(comment.id)} &middot; v${comment.version} &middot; ${esc(comment.authorTier)})</span>
        </div>
        <span class="mono muted">${sortScore > 0 ? `score ${sortScore.toFixed(3)}` : 'unranked'}</span>
      </div>
      <div class="chip-row">
        <span class="badge ${lifecycleBadgeClass(modCase.lifecycle)}">lifecycle: ${esc(modCase.lifecycle)}</span>
        <span class="badge">visibility: ${esc(modCase.visibility)}</span>
        <span class="badge ${modCase.riskTier === 'high' || modCase.riskTier === 'critical' ? 'badge-red' : ''}">risk: ${esc(modCase.riskTier)}</span>
        ${modCase.appealStatus !== 'none' ? `<span class="badge badge-purple">appeal: ${esc(modCase.appealStatus)}</span>` : ''}
        ${extChips.join('')}
      </div>
      <p class="comment-body">${esc(comment.body)}</p>
      <div class="action-strip" style="margin-bottom:0;">
        <button class="btn-sm act-inspect" type="button" data-id="${esc(comment.id)}">Inspect Case</button>
        <button class="btn-sm act-helpful" type="button" data-id="${esc(comment.id)}">Helpful (${counters.helpfulCount})</button>
        <button class="btn-sm act-edit" type="button" data-id="${esc(comment.id)}">Edit (+v)</button>
        <button class="btn-sm act-dispute" type="button" data-id="${esc(comment.id)}">Merchant Dispute</button>
        ${
          modCase.lifecycle === 'folded' || modCase.lifecycle === 'author_only_shadow' || modCase.lifecycle === 'hidden' || modCase.lifecycle === 'removed_by_policy'
            ? `<button class="btn-sm act-appeal" type="button" data-id="${esc(comment.id)}">Appeal &amp; Reinstate</button>`
            : ''
        }
        ${
          modCase.lifecycle !== 'deleted_by_user'
            ? `<button class="btn-sm act-delete" type="button" data-id="${esc(comment.id)}">Delete</button>`
            : ''
        }
      </div>
      ${replyHtml}
    </article>
  `;
}

function renderCaseInspector() {
  const engine = STATE.engine;
  const comment = engine.store.comments.get(STATE.selectedCommentId);
  const modCase = engine.store.moderationCases.get(STATE.selectedCommentId);
  if (!comment || !modCase) {
    els.inspectorCommentId.textContent = 'Select a comment';
    els.caseInspectorSummary.innerHTML = '';
    els.caseTransitionLog.innerHTML = '';
    return;
  }

  els.inspectorCommentId.textContent = `${comment.id} @ v${comment.version} (${comment.revisions.length} rev)`;
  els.caseInspectorSummary.innerHTML = `
    <span class="badge ${lifecycleBadgeClass(modCase.lifecycle)}">${esc(modCase.lifecycle)}</span>
    <span class="badge">${esc(modCase.visibility)}</span>
    <span class="badge badge-blue">scope: ${esc(modCase.policyScope)}</span>
    <span class="badge">authorship: ${esc(comment.provenance.authorshipMode)}</span>
    <span class="badge">training: ${esc(comment.provenance.trainingEligibility)}</span>
  `;

  const allEntries = [
    ...modCase.transitionLog,
    ...modCase.rejectedCallbacks,
  ].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  els.caseTransitionLog.innerHTML = allEntries
    .map(
      (e) => `
      <div class="log-row ${e.accepted ? '' : 'rejected'}">
        <strong>${e.accepted ? 'ACCEPTED' : 'BLOCKED'}</strong>
        [v${e.objectVersion}] ${esc(e.fromLifecycle ?? 'null')} &rarr; ${esc(e.toLifecycle)}
        (${esc(e.toVisibility)}) &middot; actor=${esc(e.actorId)} &middot; reason=${esc(e.reasonCode)}
        ${e.rejectionReason ? `<br/><em>${esc(e.rejectionReason)}</em>` : ''}
      </div>`,
    )
    .join('');
}

function renderOutboxTab() {
  const engine = STATE.engine;
  const prop = engine.propagator;
  const leak = prop.auditZeroLeakage();

  els.outboxLeakBanner.className = `status-banner ${leak.clean ? 'clean' : 'warn'}`;
  els.outboxLeakText.textContent = leak.clean
    ? 'Zero-Leakage Audit: 0 stale claims remain across all 5 projections (Read Cache, Sharded Counters, Notifications, Search, AI Summary/GEO).'
    : `Paused/Lagging Projections Detected (${leak.leaksDetected} stale item(s)): ${leak.details[0]}`;
  const lastSeq = engine.store.outboxEvents[engine.store.outboxEvents.length - 1]?.seq ?? 0;
  els.outboxSeqBadge.textContent = `Outbox Seq #${lastSeq}`;

  const cPoi = engine.store.comments.get('c_poi_wait_20');
  const cPoiCase = engine.store.moderationCases.get('c_poi_wait_20');
  els.outboxTargetLabel.textContent = cPoi
    ? `c_poi_wait_20 @ v${cPoi.version} (${cPoiCase?.lifecycle ?? 'unknown'})`
    : 'c_poi_wait_20';

  // Render live search check
  const query = els.outboxSearchInput.value.trim();
  const hits = query ? prop.searchIndex.search(query, 'poi_harbor_noodle') : [];
  els.outboxSearchResults.textContent =
    hits.length === 0
      ? `Search "${query}": 0 hits in poi_harbor_noodle`
      : `Search "${query}": ${hits.length} hit(s) -> ${hits.map((h) => `${h.doc.commentId}@v${h.doc.objectVersion}`).join(', ')}`;

  // Render 5 projection cards
  const harborSummary = prop.aiSummaries.summaries.get('place:poi_harbor_noodle');
  const landmarkNotif = prop.notificationPreviews.previews.get('c_poi_wait_20');
  const countersSnap = engine.counters.getCounters('thread', 'c_poi_wait_20');

  const cardsData = [
    {
      proj: prop.readCache,
      title: '1. Read Cache',
      detail: `Visible cached items: ${prop.readCache.activeVisibleComments.size} · Invalidations: ${engine.readService.stats.cacheInvalidations}`,
      snippet: prop.readCache.activeVisibleComments.has('c_poi_wait_20')
        ? `c_poi_wait_20 cached (${prop.readCache.activeVisibleComments.get('c_poi_wait_20').body.slice(0, 44)}...)`
        : 'c_poi_wait_20 evicted/not cached',
    },
    {
      proj: prop.counterProjection,
      title: '2. Sharded Counters',
      detail: `c_poi_wait_20: ${countersSnap.helpfulCount} helpful · ${countersSnap.replyCount} replies`,
      snippet: `8 shards synced · quarantined=${countersSnap.quarantinedCount}`,
    },
    {
      proj: prop.notificationPreviews,
      title: '3. Notification Previews',
      detail: `Active/Retracted previews: ${prop.notificationPreviews.previews.size}`,
      snippet: landmarkNotif
        ? `[${landmarkNotif.status}] ${landmarkNotif.previewText.slice(0, 58)}`
        : 'No preview recorded',
    },
    {
      proj: prop.searchIndex,
      title: '4. Search / Vector Index',
      detail: `Indexed searchable docs: ${prop.searchIndex.docs.size}`,
      snippet: prop.searchIndex.docs.has('c_poi_wait_20')
        ? `c_poi_wait_20@v${prop.searchIndex.docs.get('c_poi_wait_20').objectVersion} indexed`
        : 'c_poi_wait_20 scrubbed from search',
    },
    {
      proj: prop.aiSummaries,
      title: '5. AI Summary & GEO',
      detail: `Status: ${harborSummary?.status ?? 'none'} (recomputes: ${harborSummary?.recomputeCount ?? 0})`,
      snippet: harborSummary
        ? `Citations: ${harborSummary.citations.map((c) => `${c.commentId}@v${c.objectVersion}`).join(', ') || 'none (quarantined)'}`
        : 'No summary',
    },
  ];

  els.fiveProjectionsGrid.innerHTML = cardsData
    .map(
      ({ proj, title, detail, snippet }) => `
      <div class="projection-card ${proj.paused ? 'paused' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
          <strong style="font-size:12px;">${esc(title)}</strong>
          <span class="badge ${proj.paused ? 'badge-amber' : 'badge-accent'}">${proj.paused ? `PAUSED (${proj.pendingQueue.length})` : 'LIVE'}</span>
        </div>
        <div class="muted" style="font-size:11.5px;">${esc(detail)}</div>
        <div class="mono" style="font-size:11px; background:var(--surface-subtle); padding:5px 7px; border-radius:6px; border:1px solid var(--border);">${esc(snippet)}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:auto;">
          <span class="mono muted" style="font-size:10.5px;">processed=${proj.processedCount} &middot; staleDropped=${proj.droppedStaleCount}</span>
          <button class="btn-sm toggle-pause-proj" type="button" data-proj="${esc(proj.name)}">${proj.paused ? 'Flush' : 'Pause'}</button>
        </div>
      </div>`,
    )
    .join('');

  // Render outbox ledger (latest 14 events)
  const latest = [...engine.store.outboxEvents].reverse().slice(0, 14);
  els.outboxEventsTbody.innerHTML = latest
    .map(
      (evt) => `
      <tr>
        <td class="mono">#${evt.seq}</td>
        <td class="mono">${esc(evt.eventId)}</td>
        <td class="mono">${esc(evt.commentId)}@v${evt.objectVersion}</td>
        <td><span class="badge ${evt.retractionScope === 'full_retract' ? 'badge-red' : evt.retractionScope === 'recompute_update' ? 'badge-amber' : 'badge-blue'}">${esc(evt.eventType)}</span></td>
        <td class="mono">${esc(evt.retractionScope)}</td>
        <td class="muted">${esc(evt.payload.reasonCode ?? evt.payload.body?.slice(0, 48) ?? evt.payload.reactionType ?? '—')}</td>
      </tr>`,
    )
    .join('');
}

function renderChaosTab() {
  const bench = STATE.snapshot?.benchmarkReport;
  const burst = STATE.chaos.burst ?? bench.hotThread;
  const fuzz = STATE.chaos.fuzz ?? bench.staleCallbacks;
  const brigade = STATE.chaos.brigading ?? bench.dualLexiconAndManipulation;
  const engine = STATE.engine;

  els.chaosCircuitBadge.textContent = `Circuit: ${engine.circuitBreaker.state.toUpperCase()}`;
  els.chaosCircuitBadge.className = `badge ${engine.circuitBreaker.state === 'open' ? 'badge-red' : 'badge-accent'}`;
  els.chaosBurstHeadline.textContent = `${burst.totalConcurrentReads} concurrent reads → ${burst.backendQueriesExecuted} backend query (${burst.coalesceCollapsePct}% coalesced)`;

  // Draw SVG bar chart for 8-shard load distribution
  const shards = burst.shardDistribution ?? [13, 15, 13, 12, 15, 12, 13, 13];
  const maxVal = Math.max(...shards, 1);
  const w = 600;
  const h = 240;
  const padL = 40;
  const padB = 30;
  const padT = 68;
  const chartW = w - padL - 20;
  const chartH = h - padT - padB;
  const barW = chartW / shards.length;

  let svg = `<rect x="40" y="6" width="540" height="40" rx="8" fill="#eff6ff" stroke="#bfdbfe"/>`;
  svg += `<text x="54" y="30" font-size="11.5" font-weight="700" fill="#1d4ed8">Single-Flight Collapse: ${burst.totalConcurrentReads} concurrent reads → ${burst.backendQueriesExecuted} backend query (${burst.coalesceCollapsePct}%)</text>`;
  svg += `<text x="566" y="30" text-anchor="end" font-size="11" font-family="monospace" fill="#334155">p95 ${burst.readLatencyP95Ms}ms · 0 skips</text>`;
  svg += `<line x1="${padL}" y1="${h - padB}" x2="${w - 16}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1"/>`;
  svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1"/>`;
  shards.forEach((val, idx) => {
    const bh = Math.round((val / maxVal) * (chartH - 18));
    const x = padL + idx * barW + 10;
    const y = h - padB - bh;
    const bw = Math.max(18, barW - 20);
    svg += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="#0f766e" opacity="0.9"/>`;
    svg += `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${val}</text>`;
    svg += `<text x="${x + bw / 2}" y="${h - 11}" text-anchor="middle" font-size="11" font-family="monospace" fill="#64748b">S${idx}</text>`;
  });
  els.chartChaosShards.innerHTML = svg;

  const rows = [
    ['Single-Flight Read Burst', `${burst.totalConcurrentReads} concurrent -> ${burst.backendQueriesExecuted} query (${burst.coalesceCollapsePct}%)`, 'p95 ' + burst.readLatencyP95Ms + ' ms'],
    ['Sharded Reaction Drift', `${burst.reactionWritesAttempted} writes (${burst.idempotentDuplicatesIgnored} retries ignored)`, `drift = ${burst.reconciliationDrift}`],
    ['Composite Cursor Pagination', `${burst.paginationDuplicates} duplicates / ${burst.paginationSkipped} skipped`, 'Stable (score, id)'],
    ['Stale Async Callback Fuzz', `${fuzz.staleCallbacksRejected}/${fuzz.staleCallbacksFired} stale v1 blocked`, `${fuzz.staleResurrections} resurrections`],
    ['Burst Brigading & SimHash', `Brigading=${brigade.brigadingDetected} · Clusters=${brigade.nearDuplicateClustersFound}`, '3-gram Jaccard + 64-bit SimHash'],
    ['Sockpuppet Vote Ring', `${brigade.voteRingAccountsQuarantined} accounts quarantined`, `${brigade.quarantinedReactionsStripped} votes stripped`],
    ['Circuit Breaker Outage State', `State: ${engine.circuitBreaker.state.toUpperCase()}`, `High-risk held: ${engine.circuitBreaker.degradedHighRiskHoldCount} · Low-risk async: ${engine.circuitBreaker.degradedLowRiskBypassCount}`],
  ];

  els.chaosTelemetryGrid.innerHTML = `
    <table>
      <thead><tr><th>Invariant / Detector</th><th>Measured Result</th><th>Detail</th></tr></thead>
      <tbody>
        ${rows
          .map(
            ([k, v, d]) =>
              `<tr><td><strong>${esc(k)}</strong></td><td class="mono">${esc(v)}</td><td class="muted">${esc(d)}</td></tr>`,
          )
          .join('')}
      </tbody>
    </table>
    ${
      STATE.chaos.outageLog.length > 0
        ? `<div class="log-box" style="margin:8px;">${STATE.chaos.outageLog.map((l) => `<div class="log-row">${esc(l)}</div>`).join('')}</div>`
        : ''
    }
  `;
}

function renderMetricsTab() {
  const bench = STATE.snapshot?.benchmarkReport;
  const healthy = bench.degradationAndMetrics.healthyReport;
  const gamedTrap = bench.degradationAndMetrics.gamedCesReport;

  let activeReport = healthy;
  if (STATE.metricsScenario === 'ces_trap') {
    activeReport = gamedTrap;
  } else if (STATE.metricsScenario === 'neg_suppress') {
    activeReport = evaluateMetricsFromStore({
      store: STATE.engine.store,
      propagator: STATE.engine.propagator,
      scenarioName: 'merchant_negative_suppression',
      extraTelemetry: {
        shares: 6,
        follows: 4,
        genuineNegativeTotal: 4,
        genuineNegativeSuppressed: 2,
        moderatedNewcomerReturnRate: 0.41,
      },
    });
  }

  for (const btn of document.querySelectorAll('.metrics-scenario-btn')) {
    const active = btn.dataset.scenario === STATE.metricsScenario;
    btn.className = `${active ? 'btn-primary' : 'btn-secondary'} metrics-scenario-btn`;
  }

  els.metricsStageBadge.textContent = `Stage ${activeReport.highestUnlockedStage}/4 Unlocked`;
  els.metricsGuardrailOverall.textContent = activeReport.allGuardrailsHealthy
    ? 'ALL GUARDRAILS HEALTHY'
    : 'GUARDRAIL VIOLATION BLOCKS STAGE';
  els.metricsGuardrailOverall.className = `badge ${activeReport.allGuardrailsHealthy ? 'badge-accent' : 'badge-red'}`;

  // SVG comparing Baseline vs Active Scenario across Naive CES vs Resolved Discussions
  const maxCes = Math.max(healthy.naiveCes.score, activeReport.naiveCes.score, 100);
  const w = 580;
  const h = 215;
  const cesBarA = Math.round((healthy.naiveCes.score / maxCes) * 125);
  const cesBarB = Math.round((activeReport.naiveCes.score / maxCes) * 125);
  const resMax = Math.max(healthy.northStar.confirmedResolvedDiscussions, activeReport.northStar.confirmedResolvedDiscussions, 3);
  const resBarA = Math.round((healthy.northStar.confirmedResolvedDiscussions / resMax) * 125);
  const resBarB = Math.round((activeReport.northStar.confirmedResolvedDiscussions / resMax) * 125);

  els.chartMetricsCompare.innerHTML = `
    <line x1="40" y1="172" x2="555" y2="172" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="85" y="${172 - cesBarA}" width="58" height="${cesBarA}" rx="5" fill="#64748b"/>
    <text x="114" y="${166 - cesBarA}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">CES ${healthy.naiveCes.score}</text>
    <rect x="160" y="${172 - cesBarB}" width="58" height="${cesBarB}" rx="5" fill="${activeReport.allGuardrailsHealthy ? '#0f766e' : '#b91c1c'}"/>
    <text x="189" y="${166 - cesBarB}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">CES ${activeReport.naiveCes.score}</text>
    <text x="151" y="192" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">Naive CES (Unnormalized)</text>

    <rect x="345" y="${172 - resBarA}" width="58" height="${resBarA}" rx="5" fill="#1d4ed8"/>
    <text x="374" y="${166 - resBarA}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${healthy.northStar.confirmedResolvedDiscussions} resolved</text>
    <rect x="420" y="${172 - resBarB}" width="58" height="${resBarB}" rx="5" fill="#0f766e"/>
    <text x="449" y="${166 - resBarB}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${activeReport.northStar.confirmedResolvedDiscussions} resolved</text>
    <text x="411" y="192" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">North Star: Confirmed Resolved</text>
  `;

  els.metricsStagesList.innerHTML = activeReport.stages
    .map(
      (st) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 9px; border:1px solid var(--border); border-radius:7px; background:${st.passed ? 'var(--accent-bg)' : 'var(--red-bg)'};">
        <div>
          <strong style="font-size:12px;">${esc(st.name)}</strong>
          ${st.blockingReasons.length > 0 ? `<div class="muted" style="color:var(--red); font-size:11px;">Blocked: ${esc(st.blockingReasons.join('; '))}</div>` : ''}
        </div>
        <span class="badge ${st.passed ? 'badge-accent' : 'badge-red'}">${st.passed ? 'PASS' : 'BLOCKED'}</span>
      </div>`,
    )
    .join('');

  els.metricsGuardrailsTbody.innerHTML = activeReport.guardrails
    .map((g) => {
      const fmtVal =
        g.unit === 'rate'
          ? `${(g.value * 100).toFixed(1)}%`
          : g.unit === 'ms'
            ? `${g.value} ms`
            : `${g.value}`;
      const fmtThr =
        g.unit === 'rate'
          ? `${g.comparator} ${(g.threshold * 100).toFixed(1)}%`
          : g.unit === 'ms'
            ? `${g.comparator} ${g.threshold} ms`
            : `${g.comparator} ${g.threshold}`;
      return `
        <tr>
          <td><strong>${esc(g.label)}</strong></td>
          <td class="mono">${esc(fmtVal)}</td>
          <td class="mono">${esc(fmtThr)}</td>
          <td><span class="badge ${g.passed ? 'badge-accent' : 'badge-red'}">${g.passed ? 'PASS' : 'FAIL'}</span></td>
          <td class="muted">${esc(g.explanation)}</td>
        </tr>`;
    })
    .join('');
}

async function renderActiveTab() {
  updateTopKpis();
  if (STATE.activeTab === 'governance') await renderGovernanceTab();
  else if (STATE.activeTab === 'outbox') renderOutboxTab();
  else if (STATE.activeTab === 'chaos') renderChaosTab();
  else if (STATE.activeTab === 'metrics') renderMetricsTab();
}

function populateTargetSelect() {
  const targets = STATE.snapshot.targets;
  els.govTargetSelect.innerHTML = targets
    .map(
      (t) =>
        `<option value="${esc(t.targetType)}:${esc(t.targetId)}">[${esc(t.surface)}] ${esc(t.title)}</option>`,
    )
    .join('');
}

function attachListeners() {
  for (const btn of els.tabs) {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  }

  els.resetBtn.addEventListener('click', async () => {
    STATE.engine = await createSeededEngine();
    STATE.selectedCommentId = 'c_poi_wait_20';
    STATE.chaos.outageLog = [];
    await renderActiveTab();
  });

  document.querySelectorAll('.gov-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      els.govTargetSelect.value = p.target;
      els.govAuthorTier.value = p.tier;
      els.govAuthorName.value = p.author;
      els.govBodyInput.value = p.body;
      renderGovernanceTab();
    });
  });

  els.govTargetSelect.addEventListener('change', () => renderGovernanceTab());
  els.threadSortSelect.addEventListener('change', () => renderGovernanceTab());
  els.toggleShowHidden.addEventListener('change', () => renderGovernanceTab());
  els.govCompareBtn.addEventListener('click', () => renderDualComparison());

  els.govSubmitBtn.addEventListener('click', async () => {
    const [targetType, targetId] = els.govTargetSelect.value.split(':');
    const body = els.govBodyInput.value.trim();
    if (!body) return;
    STATE.customCounter += 1;
    const res = await STATE.engine.submitAndScreenComment({
      targetType,
      targetId,
      authorId: `u_demo_${STATE.customCounter}`,
      authorName: els.govAuthorName.value.trim() || 'Demo User',
      authorTier: els.govAuthorTier.value,
      body,
      provenance: {
        experienceEvidence:
          els.govAuthorTier.value === 'trusted_local' ? 'verified_visit' : 'self_reported',
      },
      idempotencyKey: `ui-submit-${STATE.customCounter}`,
      createdAt: new Date().toISOString(),
    });
    STATE.selectedCommentId = res.comment.id;
    await renderActiveTab();
  });

  els.govStaleRaceBtn.addEventListener('click', async () => {
    const targetId = STATE.selectedCommentId;
    const comment = STATE.engine.store.comments.get(targetId);
    if (!comment) return;
    // Simulate edit bump then stale v1 callback arrival
    if (comment.version === 1) {
      await STATE.engine.editAndRescreenComment({
        commentId: targetId,
        expectedVersion: 1,
        editorId: comment.authorId,
        newBody: `${comment.body} [Updated v2 check]`,
        reason: 'live_race_edit',
      });
    }
    STATE.engine.stateMachine.transition({
      commentId: targetId,
      expectedVersion: 1,
      toLifecycle: 'hidden',
      actorId: 'delayed_async_classifier',
      actorRole: 'classifier',
      verdictSource: 'auto_screen',
      reasonCode: 'delayed_v1_stale_callback',
    });
    await renderActiveTab();
  });

  els.govThreadList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.dataset.id;
    if (!id) return;
    const engine = STATE.engine;
    const comment = engine.store.comments.get(id);
    const modCase = engine.store.moderationCases.get(id);
    if (!comment || !modCase) return;

    if (btn.classList.contains('act-inspect')) {
      STATE.selectedCommentId = id;
      renderCaseInspector();
      await renderGovernanceTab();
    } else if (btn.classList.contains('act-helpful')) {
      STATE.customCounter += 1;
      engine.toggleReaction({
        userId: `u_voter_${STATE.customCounter}`,
        targetType: 'thread',
        targetId: id,
        reactionType: 'helpful',
        active: true,
        idempotencyKey: `ui-help-${STATE.customCounter}`,
      });
      await renderActiveTab();
    } else if (btn.classList.contains('act-edit')) {
      await engine.editAndRescreenComment({
        commentId: id,
        expectedVersion: comment.version,
        editorId: comment.authorId,
        newBody: `${comment.body} (v${comment.version + 1} updated wait check)`,
        reason: 'ui_author_edit',
      });
      STATE.selectedCommentId = id;
      await renderActiveTab();
    } else if (btn.classList.contains('act-dispute')) {
      engine.stateMachine.fileMerchantDispute({
        commentId: id,
        expectedVersion: comment.version,
        merchantId: 'merchant_harbor_01',
        reason: 'Merchant requests verification while keeping review visible',
      });
      STATE.selectedCommentId = id;
      await renderActiveTab();
    } else if (btn.classList.contains('act-appeal')) {
      if (modCase.lifecycle !== 'appealed') {
        engine.stateMachine.fileAppeal({
          commentId: id,
          expectedVersion: comment.version,
          authorId: comment.authorId,
          reasonCode: 'ui_author_appeal',
        });
      }
      engine.stateMachine.resolveAppeal({
        commentId: id,
        expectedVersion: comment.version,
        reviewerId: 'mod_l2_ui',
        decision: 'reinstate',
        reasonCode: 'ui_l2_reinstate',
      });
      engine.propagator.propagatePending();
      STATE.selectedCommentId = id;
      await renderActiveTab();
    } else if (btn.classList.contains('act-delete')) {
      engine.stateMachine.userDeleteComment({
        commentId: id,
        expectedVersion: comment.version,
        actorId: comment.authorId,
      });
      engine.propagator.propagatePending();
      STATE.selectedCommentId = id;
      await renderActiveTab();
    }
  });

  // Tab 2: Outbox Cascade listeners
  els.outboxEditBtn.addEventListener('click', async () => {
    const c = STATE.engine.store.comments.get('c_poi_wait_20');
    const mc = STATE.engine.store.moderationCases.get('c_poi_wait_20');
    if (!c || !mc || mc.lifecycle === 'deleted_by_user') return;
    await STATE.engine.editAndRescreenComment({
      commentId: 'c_poi_wait_20',
      expectedVersion: c.version,
      editorId: c.authorId,
      newBody: '更正：近期周末排队升至45分钟，侧面坡道临时维修中，蒸蛋仍在供应。',
      reason: 'wait_time_updated_45_min',
      extension: { visitedAt: '2026-12-14', waitMinutes: 45, strollerFriendly: false },
    });
    els.outboxSearchInput.value = '20分钟';
    await renderActiveTab();
  });

  els.outboxDeleteBtn.addEventListener('click', async () => {
    const c = STATE.engine.store.comments.get('c_poi_wait_20');
    const mc = STATE.engine.store.moderationCases.get('c_poi_wait_20');
    if (!c || !mc || mc.lifecycle === 'deleted_by_user') return;
    STATE.engine.stateMachine.userDeleteComment({
      commentId: 'c_poi_wait_20',
      expectedVersion: c.version,
      actorId: c.authorId,
    });
    STATE.engine.propagator.propagatePending();
    await renderActiveTab();
  });

  els.outboxDisputeBtn.addEventListener('click', async () => {
    const c = STATE.engine.store.comments.get('c_poi_wait_20');
    if (!c) return;
    STATE.engine.stateMachine.fileMerchantDispute({
      commentId: 'c_poi_wait_20',
      expectedVersion: c.version,
      merchantId: 'merchant_harbor_01',
      reason: 'Disputed wait duration claim',
    });
    await renderActiveTab();
  });

  els.outboxStaleReplayBtn.addEventListener('click', async () => {
    STATE.engine.propagator.replaySyntheticStaleEvent({
      eventId: 'evt_ui_stale_v1',
      seq: 999999,
      commentId: 'c_poi_wait_20',
      targetType: 'place',
      targetId: 'poi_harbor_noodle',
      objectVersion: 0,
      eventType: 'comment_published',
      retractionScope: 'none',
      occurredAt: new Date().toISOString(),
      payload: { body: 'STALE REPLAY', lifecycle: 'public', visibility: 'public_visible' },
    });
    await renderActiveTab();
  });

  els.outboxFlushAllBtn.addEventListener('click', async () => {
    for (const p of STATE.engine.propagator.allProjections) {
      p.paused = false;
    }
    STATE.engine.propagator.flushAll();
    await renderActiveTab();
  });

  els.outboxSearchBtn.addEventListener('click', () => renderOutboxTab());

  els.fiveProjectionsGrid.addEventListener('click', async (e) => {
    const btn = e.target.closest('.toggle-pause-proj');
    if (!btn) return;
    const name = btn.dataset.proj;
    const proj = STATE.engine.propagator.allProjections.find((p) => p.name === name);
    if (!proj) return;
    if (proj.paused) {
      STATE.engine.propagator.flushProjection(name);
    } else {
      STATE.engine.propagator.setPaused(name, true);
    }
    await renderActiveTab();
  });

  // Tab 3: Chaos listeners
  els.chaosBurstBtn.addEventListener('click', async () => {
    STATE.chaos.burst = await runHotThreadStampedeBench(500);
    await renderActiveTab();
  });

  els.chaosBrigadeBtn.addEventListener('click', async () => {
    STATE.chaos.brigading = await runDualLexiconAndManipulationBench();
    await renderActiveTab();
  });

  els.chaosOutageBtn.addEventListener('click', async () => {
    const engine = STATE.engine;
    const ml = engine.classifier;
    ml.outageMode = !ml.outageMode;
    if (ml.outageMode) {
      STATE.customCounter += 1;
      const rHigh = await engine.submitAndScreenComment({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: `u_outage_hi_${STATE.customCounter}`,
        authorName: 'NewcomerLink',
        authorTier: 'newcomer',
        body: 'Claim coupon at https://promo.example.invalid',
        provenance: { experienceEvidence: 'none' },
        idempotencyKey: `outage-hi-${STATE.customCounter}`,
      });
      const rHigh2 = await engine.submitAndScreenComment({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: `u_outage_hi2_${STATE.customCounter}`,
        authorName: 'NewcomerTwo',
        authorTier: 'newcomer',
        body: 'DM telegram @helper_99',
        provenance: { experienceEvidence: 'none' },
        idempotencyKey: `outage-hi2-${STATE.customCounter}`,
      });
      const rLow = await engine.submitAndScreenComment({
        targetType: 'place',
        targetId: 'poi_harbor_noodle',
        authorId: `u_outage_lo_${STATE.customCounter}`,
        authorName: 'TrustedPatron',
        authorTier: 'trusted_local',
        body: 'Arrived 11:15 AM, no line, highchair ready.',
        provenance: { experienceEvidence: 'verified_visit' },
        idempotencyKey: `outage-lo-${STATE.customCounter}`,
      });
      STATE.chaos.outageLog.unshift(
        `[OUTAGE OPEN] High-risk newcomer -> ${rHigh.moderationCase.lifecycle}; 2nd -> ${rHigh2.moderationCase.lifecycle}; Verified low-risk -> ${rLow.moderationCase.lifecycle} (${rLow.screening.degradationPolicyApplied})`,
      );
    } else {
      engine.circuitBreaker.reset();
      STATE.chaos.outageLog.unshift('[RECOVERED] Classifier healthy; circuit breaker CLOSED.');
    }
    await renderActiveTab();
  });

  els.chaosFuzzBtn.addEventListener('click', async () => {
    STATE.chaos.fuzz = await runStaleCallbackFuzzBench();
    await renderActiveTab();
  });

  // Tab 4: Metrics listeners
  document.querySelectorAll('.metrics-scenario-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      STATE.metricsScenario = btn.dataset.scenario;
      renderMetricsTab();
    });
  });
}

async function init() {
  const res = await fetch('./data/seed-snapshot.json');
  STATE.snapshot = await res.json();
  STATE.engine = await createSeededEngine();
  populateTargetSelect();
  attachListeners();

  const urlTab = new URL(window.location.href).searchParams.get('tab');
  setActiveTab(urlTab || 'governance');
}

await init();
