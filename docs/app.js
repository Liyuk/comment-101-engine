import {
  WALKTHROUGH_STEPS,
  WORKBENCH_COPY,
  createSeededEngine,
  evaluateMetricsFromStore,
  localizeBlocker,
  localizeGuardrail,
  localizeStageName,
  resolveLocale,
  runDualLexiconAndManipulationBench,
  runHotThreadStampedeBench,
  runStaleCallbackFuzzBench,
  runWalkthroughStep,
} from './lib/index.js';

const STATE = {
  engine: null,
  snapshot: null,
  locale: 'en',
  snippetMode: 'import',
  selectedCommentId: 'c_poi_wait_20',
  activeTab: 'governance',
  activeTourStep: 'outage1_boolean_regex',
  outageViewMode: 'compare',
  tourOutcome: null,
  chaos: {
    burst: null,
    fuzz: null,
    brigading: null,
    outageLog: [],
  },
  metricsScenario: 'healthy',
  customCounter: 1,
};

const SNIPPETS = {
  import: `import { createSeededEngine, DualZoneLexiconEngine } from 'comment-101-engine';\nconst engine = await createSeededEngine();\nconst verdict = engine.lexicon.evaluate({ body: '加我微信 wx_refund99', surface: 'comment_zone' });`,
  cli: `npx --yes comment-101-engine bench\nnpx --yes comment-101-engine eval --surface comment_zone --text "加我微信 wx_refund99"`,
};

const els = {
  langEnBtn: document.getElementById('lang-en-btn'),
  langZhBtn: document.getElementById('lang-zh-btn'),
  badgeVersion: document.getElementById('badge-version'),
  topbarSubtitle: document.getElementById('topbar-subtitle'),
  resetBtn: document.getElementById('reset-engine-btn'),
  topLinkRepo: document.getElementById('top-link-repo'),
  topLinkLandscape: document.getElementById('top-link-landscape'),
  topLinkStory: document.getElementById('top-link-story'),

  posEyebrow: document.getElementById('pos-eyebrow'),
  posWhatTitle: document.getElementById('pos-what-title'),
  posWhatBody: document.getElementById('pos-what-body'),
  posBoundaryTitle: document.getElementById('pos-boundary-title'),
  posBoundaryBody: document.getElementById('pos-boundary-body'),
  posNotTitle: document.getElementById('pos-not-title'),
  posNotLink: document.getElementById('pos-not-link'),
  posCompanionLabel: document.getElementById('pos-companion-label'),
  posEngineLabel: document.getElementById('pos-engine-label'),

  snippetTitle: document.getElementById('snippet-title'),
  snippetHint: document.getElementById('snippet-hint'),
  snippetTabImport: document.getElementById('snippet-tab-import'),
  snippetTabCli: document.getElementById('snippet-tab-cli'),
  snippetCodeText: document.getElementById('snippet-code-text'),
  snippetCopyBtn: document.getElementById('snippet-copy-btn'),

  tourHeaderTitle: document.getElementById('tour-header-title'),
  tourHeaderSub: document.getElementById('tour-header-sub'),
  outageModeBtns: [...document.querySelectorAll('.btn-mode')],
  outageModeNaive: document.getElementById('outage-mode-naive'),
  outageModeCompare: document.getElementById('outage-mode-compare'),
  outageModeFixed: document.getElementById('outage-mode-fixed'),
  tourCards: [...document.querySelectorAll('.tour-card')],
  tourRunBtns: [...document.querySelectorAll('.tour-run-btn')],
  tourStep1Badge: document.getElementById('tour-step1-badge'),
  tourStep1Active: document.getElementById('tour-step1-active'),
  tourStep1Title: document.getElementById('tour-step1-title'),
  tourStep1Desc: document.getElementById('tour-step1-desc'),
  tourStep1Btn: document.getElementById('tour-step1-btn'),
  tourStep2Badge: document.getElementById('tour-step2-badge'),
  tourStep2Active: document.getElementById('tour-step2-active'),
  tourStep2Title: document.getElementById('tour-step2-title'),
  tourStep2Desc: document.getElementById('tour-step2-desc'),
  tourStep2Btn: document.getElementById('tour-step2-btn'),
  tourStep3Badge: document.getElementById('tour-step3-badge'),
  tourStep3Active: document.getElementById('tour-step3-active'),
  tourStep3Title: document.getElementById('tour-step3-title'),
  tourStep3Desc: document.getElementById('tour-step3-desc'),
  tourStep3Btn: document.getElementById('tour-step3-btn'),
  tourStep4Badge: document.getElementById('tour-step4-badge'),
  tourStep4Active: document.getElementById('tour-step4-active'),
  tourStep4Title: document.getElementById('tour-step4-title'),
  tourStep4Desc: document.getElementById('tour-step4-desc'),
  tourStep4Btn: document.getElementById('tour-step4-btn'),

  outageStage: document.getElementById('outage-stage'),
  walkthroughOutcomeTitle: document.getElementById('walkthrough-outcome-title'),
  walkthroughOutcomeBody: document.getElementById('walkthrough-outcome-body'),
  walkthroughOutcomeChips: document.getElementById('walkthrough-outcome-chips'),
  stageBtnNaive: document.getElementById('stage-btn-naive'),
  stageBtnFixed: document.getElementById('stage-btn-fixed'),
  stageBtnDeepTab: document.getElementById('stage-btn-deep-tab'),
  outageBlockBreaksTitle: document.getElementById('outage-block-breaks-title'),
  outageBlockBreaksBody: document.getElementById('outage-block-breaks-body'),
  outageBlockDiffTitle: document.getElementById('outage-block-diff-title'),
  outageBlockLearnTitle: document.getElementById('outage-block-learn-title'),
  outageBlockLearnBody: document.getElementById('outage-block-learn-body'),
  outageSourceLinks: document.getElementById('outage-source-links'),
  diffColNaive: document.getElementById('diff-col-naive'),
  diffColFixed: document.getElementById('diff-col-fixed'),
  diffNaiveColTitle: document.getElementById('diff-naive-col-title'),
  diffFixedColTitle: document.getElementById('diff-fixed-col-title'),
  diffNaiveBadge: document.getElementById('diff-naive-badge'),
  diffFixedBadge: document.getElementById('diff-fixed-badge'),
  diffNaiveSummary: document.getElementById('diff-naive-summary'),
  diffFixedSummary: document.getElementById('diff-fixed-summary'),
  diffNaiveRows: document.getElementById('diff-naive-rows'),
  diffFixedRows: document.getElementById('diff-fixed-rows'),
  diffNaiveTrace: document.getElementById('diff-naive-trace'),
  diffFixedTrace: document.getElementById('diff-fixed-trace'),

  tabs: [...document.querySelectorAll('.tab-btn')],
  panels: [...document.querySelectorAll('.panel')],
  tabBtnGovernance: document.getElementById('tab-btn-governance'),
  tabBtnOutbox: document.getElementById('tab-btn-outbox'),
  tabBtnChaos: document.getElementById('tab-btn-chaos'),
  tabBtnMetrics: document.getElementById('tab-btn-metrics'),

  kpiIntegrityLabel: document.getElementById('kpi-integrity-label'),
  kpiResurrections: document.getElementById('kpi-resurrections'),
  kpiRejected: document.getElementById('kpi-rejected'),
  kpiRetractionLabel: document.getElementById('kpi-retraction-label'),
  kpiLeaks: document.getElementById('kpi-leaks'),
  kpiRetractionSla: document.getElementById('kpi-retraction-sla'),
  kpiHotthreadLabel: document.getElementById('kpi-hotthread-label'),
  kpiCoalesce: document.getElementById('kpi-coalesce'),
  kpiShards: document.getElementById('kpi-shards'),
  kpiDualzoneLabel: document.getElementById('kpi-dualzone-label'),
  kpiNegatives: document.getElementById('kpi-negatives'),
  kpiDualFp: document.getElementById('kpi-dual-fp'),

  govComposerCard: document.getElementById('gov-composer-card'),
  govComposerTitle: document.getElementById('gov-composer-title'),
  activeClassifierBadge: document.getElementById('active-classifier-badge'),
  presetNegativePoi: document.getElementById('preset-negative-poi'),
  presetAntifraudContent: document.getElementById('preset-antifraud-content'),
  presetScamComment: document.getElementById('preset-scam-comment'),
  presetObfuscatedPii: document.getElementById('preset-obfuscated-pii'),
  govTargetLabel: document.getElementById('gov-target-label'),
  govTargetSelect: document.getElementById('gov-target-select'),
  govAuthorTierLabel: document.getElementById('gov-author-tier-label'),
  govAuthorTier: document.getElementById('gov-author-tier'),
  govAuthorNameLabel: document.getElementById('gov-author-name-label'),
  govAuthorName: document.getElementById('gov-author-name'),
  govBodyLabel: document.getElementById('gov-body-label'),
  govBodyInput: document.getElementById('gov-body-input'),
  govSubmitBtn: document.getElementById('gov-submit-btn'),
  govCompareBtn: document.getElementById('gov-compare-btn'),
  govStaleRaceBtn: document.getElementById('gov-stale-race-btn'),
  dualVerdictBox: document.getElementById('dual-verdict-box'),
  caseInspectorCard: document.getElementById('case-inspector-card'),
  govInspectorTitle: document.getElementById('gov-inspector-title'),
  inspectorCommentId: document.getElementById('inspector-comment-id'),
  caseInspectorSummary: document.getElementById('case-inspector-summary'),
  caseTransitionLog: document.getElementById('case-transition-log'),
  govThreadCard: document.getElementById('gov-thread-card'),
  govThreadTitle: document.getElementById('gov-thread-title'),
  threadSortLabel: document.getElementById('thread-sort-label'),
  threadSortSelect: document.getElementById('thread-sort-select'),
  toggleShowHidden: document.getElementById('toggle-show-hidden'),
  toggleShowHiddenLabel: document.getElementById('toggle-show-hidden-label'),
  govThreadList: document.getElementById('gov-thread-list'),

  outboxLeakBanner: document.getElementById('outbox-leak-banner'),
  outboxLeakText: document.getElementById('outbox-leak-text'),
  outboxSeqBadge: document.getElementById('outbox-seq-badge'),
  outboxMutationTitle: document.getElementById('outbox-mutation-title'),
  outboxWatermarkBadge: document.getElementById('outbox-watermark-badge'),
  outboxEditBtn: document.getElementById('outbox-edit-btn'),
  outboxDeleteBtn: document.getElementById('outbox-delete-btn'),
  outboxDisputeBtn: document.getElementById('outbox-dispute-btn'),
  outboxStaleReplayBtn: document.getElementById('outbox-stale-replay-btn'),
  outboxFlushAllBtn: document.getElementById('outbox-flush-all-btn'),
  outboxSearchLabel: document.getElementById('outbox-search-label'),
  outboxSearchInput: document.getElementById('outbox-search-input'),
  outboxSearchBtn: document.getElementById('outbox-search-btn'),
  outboxSearchResults: document.getElementById('outbox-search-results'),
  fiveProjectionsGrid: document.getElementById('five-projections-grid'),
  outboxLedgerTitle: document.getElementById('outbox-ledger-title'),
  outboxLedgerSub: document.getElementById('outbox-ledger-sub'),
  outboxThSeq: document.getElementById('outbox-th-seq'),
  outboxThEventId: document.getElementById('outbox-th-eventid'),
  outboxThCommentVer: document.getElementById('outbox-th-commentver'),
  outboxThEventType: document.getElementById('outbox-th-eventtype'),
  outboxThScope: document.getElementById('outbox-th-scope'),
  outboxThPayload: document.getElementById('outbox-th-payload'),
  outboxEventsTbody: document.getElementById('outbox-events-tbody'),

  chaosControlsTitle: document.getElementById('chaos-controls-title'),
  chaosCircuitBadge: document.getElementById('chaos-circuit-badge'),
  chaosBurstBtn: document.getElementById('chaos-burst-btn'),
  chaosBrigadeBtn: document.getElementById('chaos-brigade-btn'),
  chaosOutageBtn: document.getElementById('chaos-outage-btn'),
  chaosFuzzBtn: document.getElementById('chaos-fuzz-btn'),
  chaosChartCard: document.getElementById('chaos-chart-card'),
  chaosChartTitle: document.getElementById('chaos-chart-title'),
  chaosBurstHeadline: document.getElementById('chaos-burst-headline'),
  chaosLegendShards: document.getElementById('chaos-legend-shards'),
  chaosLegendReads: document.getElementById('chaos-legend-reads'),
  chartChaosShards: document.getElementById('chart-chaos-shards'),
  chaosTelemetryCard: document.getElementById('chaos-telemetry-card'),
  chaosTelemetryTitle: document.getElementById('chaos-telemetry-title'),
  chaosTelemetryBadge: document.getElementById('chaos-telemetry-badge'),
  chaosTelemetryGrid: document.getElementById('chaos-telemetry-grid'),

  metricsTitle: document.getElementById('metrics-title'),
  metricsBtnHealthy: document.getElementById('metrics-btn-healthy'),
  metricsBtnCesTrap: document.getElementById('metrics-btn-ces-trap'),
  metricsBtnNegSuppress: document.getElementById('metrics-btn-neg-suppress'),
  metricsFormulaPrefix: document.getElementById('metrics-formula-prefix'),
  metricsFormulaSuffix: document.getElementById('metrics-formula-suffix'),
  metricsCompareTitle: document.getElementById('metrics-compare-title'),
  metricsStageBadge: document.getElementById('metrics-stage-badge'),
  chartMetricsCompare: document.getElementById('chart-metrics-compare'),
  metricsStagesTitle: document.getElementById('metrics-stages-title'),
  metricsStagesList: document.getElementById('metrics-stages-list'),
  metricsGuardrailsTitle: document.getElementById('metrics-guardrails-title'),
  metricsGuardrailOverall: document.getElementById('metrics-guardrail-overall'),
  metricsThGuardrail: document.getElementById('metrics-th-guardrail'),
  metricsThValue: document.getElementById('metrics-th-value'),
  metricsThThreshold: document.getElementById('metrics-th-threshold'),
  metricsThStatus: document.getElementById('metrics-th-status'),
  metricsThWhy: document.getElementById('metrics-th-why'),
  metricsGuardrailsTbody: document.getElementById('metrics-guardrails-tbody'),
};

const PRESET_TARGETS = {
  negative_poi: { target: 'place:poi_harbor_noodle', tier: 'regular' },
  antifraud_content: { target: 'content:guide_antifraud_dining', tier: 'official' },
  scam_comment: { target: 'place:poi_harbor_noodle', tier: 'newcomer' },
  obfuscated_pii: { target: 'place:poi_harbor_noodle', tier: 'newcomer' },
};

function t() {
  return WORKBENCH_COPY[STATE.locale];
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lifecycleBadgeClass(state) {
  if (state === 'public' || state === 'reinstated' || state === 'public_visible') return 'state-public';
  if (
    state === 'author_only_shadow' ||
    state === 'folded' ||
    state === 'folded_low_weight' ||
    state === 'merchant_disputed_visible'
  ) {
    return 'state-shadow';
  }
  if (
    state === 'pending_manual' ||
    state === 'pending_hidden' ||
    state === 'pre_screened' ||
    state === 'submitted' ||
    state === 'appealed' ||
    state === 'held'
  ) {
    return 'state-held';
  }
  if (state === 'deleted_by_user' || state === 'retracted_invisible' || state === 'retracted') {
    return 'state-retracted';
  }
  if (state === 'removed_by_policy' || state === 'upheld' || state === 'rejected') {
    return 'state-rejected';
  }
  return 'badge-indigo';
}

function renderSnippetBar() {
  const copy = t();
  els.snippetTitle.textContent = copy.snippet.title;
  els.snippetHint.textContent = copy.snippet.hint;
  els.snippetTabImport.textContent = copy.snippet.tabImport;
  els.snippetTabCli.textContent = copy.snippet.tabCli;
  els.snippetTabImport.classList.toggle('active', STATE.snippetMode === 'import');
  els.snippetTabImport.setAttribute('aria-selected', String(STATE.snippetMode === 'import'));
  els.snippetTabCli.classList.toggle('active', STATE.snippetMode === 'cli');
  els.snippetTabCli.setAttribute('aria-selected', String(STATE.snippetMode === 'cli'));
  els.snippetCodeText.textContent = SNIPPETS[STATE.snippetMode];
  if (!els.snippetCopyBtn.classList.contains('copied')) {
    els.snippetCopyBtn.textContent = copy.snippet.copyBtn;
  }
}

function applyStaticTranslations() {
  const copy = t();
  document.documentElement.lang = copy.htmlLang;
  document.title = copy.pageTitle;

  els.langEnBtn.classList.toggle('active', STATE.locale === 'en');
  els.langZhBtn.classList.toggle('active', STATE.locale === 'zh');

  els.badgeVersion.textContent = copy.topbar.versionBadge;
  els.topbarSubtitle.textContent = copy.topbar.subtitle;
  els.resetBtn.textContent = copy.topbar.resetBtn;
  els.topLinkRepo.textContent = copy.topbar.githubRepo;
  els.topLinkLandscape.textContent = copy.topbar.landscape;
  els.topLinkStory.textContent = copy.topbar.projectStory;

  els.posEyebrow.textContent = copy.positioning.eyebrow;
  els.posWhatTitle.textContent = copy.positioning.whatTitle;
  els.posWhatBody.textContent = copy.positioning.whatBody;
  els.posBoundaryTitle.textContent = copy.positioning.boundaryTitle;
  els.posBoundaryBody.textContent = copy.positioning.boundaryBody;
  els.posNotTitle.textContent = copy.positioning.notTitle;
  els.posNotLink.innerHTML = `<strong>${esc(copy.positioning.notLinkText)}</strong>`;
  els.posCompanionLabel.textContent = copy.positioning.notCompanionLabel;
  els.posEngineLabel.textContent = copy.positioning.notEngineLabel;

  renderSnippetBar();

  els.tourHeaderTitle.textContent = copy.walkthrough.headerTitle;
  els.tourHeaderSub.textContent = copy.walkthrough.headerSub;
  els.outageModeNaive.textContent = copy.walkthrough.naiveBtn;
  els.outageModeCompare.textContent = copy.walkthrough.compareBtn;
  els.outageModeFixed.textContent = copy.walkthrough.fixedBtn;
  els.stageBtnNaive.textContent = copy.walkthrough.naiveBtn;
  els.stageBtnFixed.textContent = copy.walkthrough.fixedBtn;
  els.stageBtnDeepTab.textContent = copy.walkthrough.deepTabBtn;
  els.outageBlockBreaksTitle.textContent = copy.walkthrough.blockBreaksTitle;
  els.outageBlockDiffTitle.textContent = copy.walkthrough.blockDiffTitle;
  els.outageBlockLearnTitle.textContent = copy.walkthrough.blockLearnTitle;
  els.diffNaiveColTitle.textContent = copy.walkthrough.naiveColTitle;
  els.diffFixedColTitle.textContent = copy.walkthrough.fixedColTitle;

  const s1 = copy.walkthrough.steps.outage1_boolean_regex;
  els.tourStep1Badge.textContent = s1.badge;
  els.tourStep1Active.textContent = s1.activeBadge;
  els.tourStep1Title.textContent = s1.title;
  els.tourStep1Desc.textContent = s1.summary;
  els.tourStep1Btn.textContent = s1.cta;

  const s2 = copy.walkthrough.steps.outage2_ghosting_cascade;
  els.tourStep2Badge.textContent = s2.badge;
  els.tourStep2Active.textContent = s2.activeBadge;
  els.tourStep2Title.textContent = s2.title;
  els.tourStep2Desc.textContent = s2.summary;
  els.tourStep2Btn.textContent = s2.cta;

  const s3 = copy.walkthrough.steps.outage3_viral_lockup;
  els.tourStep3Badge.textContent = s3.badge;
  els.tourStep3Active.textContent = s3.activeBadge;
  els.tourStep3Title.textContent = s3.title;
  els.tourStep3Desc.textContent = s3.summary;
  els.tourStep3Btn.textContent = s3.cta;

  const s4 = copy.walkthrough.steps.outage4_brigading_sort;
  els.tourStep4Badge.textContent = s4.badge;
  els.tourStep4Active.textContent = s4.activeBadge;
  els.tourStep4Title.textContent = s4.title;
  els.tourStep4Desc.textContent = s4.summary;
  els.tourStep4Btn.textContent = s4.cta;

  els.tabBtnGovernance.textContent = copy.tabs.governance;
  els.tabBtnOutbox.textContent = copy.tabs.outbox;
  els.tabBtnChaos.textContent = copy.tabs.chaos;
  els.tabBtnMetrics.textContent = copy.tabs.metrics;

  // Tab 1 static copy
  els.govComposerTitle.textContent = copy.gov.composerTitle;
  els.activeClassifierBadge.textContent = copy.gov.classifierBadge;
  els.presetNegativePoi.textContent = copy.gov.presets.negative_poi.label;
  els.presetAntifraudContent.textContent = copy.gov.presets.antifraud_content.label;
  els.presetScamComment.textContent = copy.gov.presets.scam_comment.label;
  els.presetObfuscatedPii.textContent = copy.gov.presets.obfuscated_pii.label;
  els.govTargetLabel.textContent = copy.gov.targetLabel;
  els.govAuthorTierLabel.textContent = copy.gov.authorTierLabel;
  for (const opt of els.govAuthorTier.options) {
    if (copy.gov.authorTiers[opt.value]) {
      opt.textContent = copy.gov.authorTiers[opt.value];
    }
  }
  els.govAuthorNameLabel.textContent = copy.gov.authorNameLabel;
  els.govBodyLabel.textContent = copy.gov.bodyLabel;
  els.govSubmitBtn.textContent = copy.gov.submitBtn;
  els.govCompareBtn.textContent = copy.gov.compareBtn;
  els.govStaleRaceBtn.textContent = copy.gov.staleRaceBtn;
  els.govInspectorTitle.textContent = copy.gov.inspectorTitle;
  els.govThreadTitle.textContent = copy.gov.threadTitle;
  els.threadSortLabel.textContent = copy.gov.sortLabel;
  for (const opt of els.threadSortSelect.options) {
    if (copy.gov.sortOptions[opt.value]) {
      opt.textContent = copy.gov.sortOptions[opt.value];
    }
  }
  els.toggleShowHiddenLabel.textContent = copy.gov.inspectHiddenLabel;

  // Tab 2 static copy
  els.outboxWatermarkBadge.textContent = copy.outbox.watermarkBadge;
  els.outboxEditBtn.textContent = copy.outbox.editBtn;
  els.outboxDeleteBtn.textContent = copy.outbox.deleteBtn;
  els.outboxDisputeBtn.textContent = copy.outbox.disputeBtn;
  els.outboxStaleReplayBtn.textContent = copy.outbox.staleReplayBtn;
  els.outboxFlushAllBtn.textContent = copy.outbox.flushAllBtn;
  els.outboxSearchLabel.textContent = copy.outbox.searchLabel;
  els.outboxSearchInput.placeholder = copy.outbox.searchPlaceholder;
  els.outboxSearchBtn.textContent = copy.outbox.searchBtn;
  els.outboxLedgerTitle.textContent = copy.outbox.ledgerTitle;
  els.outboxLedgerSub.textContent = copy.outbox.ledgerSub;
  els.outboxThSeq.textContent = copy.outbox.headers.seq;
  els.outboxThEventId.textContent = copy.outbox.headers.eventId;
  els.outboxThCommentVer.textContent = copy.outbox.headers.commentVer;
  els.outboxThEventType.textContent = copy.outbox.headers.eventType;
  els.outboxThScope.textContent = copy.outbox.headers.scope;
  els.outboxThPayload.textContent = copy.outbox.headers.payload;

  // Tab 3 static copy
  els.chaosControlsTitle.textContent = copy.chaos.controlsTitle;
  els.chaosBurstBtn.textContent = copy.chaos.burstBtn;
  els.chaosBrigadeBtn.textContent = copy.chaos.brigadeBtn;
  els.chaosOutageBtn.textContent = copy.chaos.outageBtn;
  els.chaosFuzzBtn.textContent = copy.chaos.fuzzBtn;
  els.chaosChartTitle.textContent = copy.chaos.chartTitle;
  els.chaosLegendShards.textContent = copy.chaos.legendShards;
  els.chaosLegendReads.textContent = copy.chaos.legendReads;
  els.chaosTelemetryTitle.textContent = copy.chaos.telemetryTitle;
  els.chaosTelemetryBadge.textContent = copy.chaos.telemetryBadge;

  // Tab 4 static copy
  els.metricsTitle.textContent = copy.metrics.title;
  els.metricsBtnHealthy.textContent = copy.metrics.scenarios.healthy;
  els.metricsBtnCesTrap.textContent = copy.metrics.scenarios.ces_trap;
  els.metricsBtnNegSuppress.textContent = copy.metrics.scenarios.neg_suppress;
  els.metricsFormulaPrefix.textContent = copy.metrics.formulaPrefix;
  els.metricsFormulaSuffix.textContent = copy.metrics.formulaSuffix;
  els.metricsCompareTitle.textContent = copy.metrics.compareTitle;
  els.metricsStagesTitle.textContent = copy.metrics.stagesTitle;
  els.metricsGuardrailsTitle.textContent = copy.metrics.guardrailsTitle;
  els.metricsThGuardrail.textContent = copy.metrics.headers[0];
  els.metricsThValue.textContent = copy.metrics.headers[1];
  els.metricsThThreshold.textContent = copy.metrics.headers[2];
  els.metricsThStatus.textContent = copy.metrics.headers[3];
  els.metricsThWhy.textContent = copy.metrics.headers[4];
}

function renderDiffRows(rows, locale) {
  return rows
    .map((r) => {
      const badgeCls =
        r.status === 'pass' ? 'state-public' : r.status === 'warn' ? 'state-shadow' : 'state-rejected';
      return `
        <div class="diff-row">
          <span class="diff-row-label">${esc(r.label[locale])}</span>
          <span class="badge ${badgeCls}">${esc(r.value[locale])}</span>
        </div>`;
    })
    .join('');
}

function renderWalkthroughState() {
  const copy = t();
  const locale = STATE.locale;
  const activeId = STATE.activeTourStep || 'outage1_boolean_regex';
  const stepMap = {
    outage1_boolean_regex: els.tourStep1Active,
    outage2_ghosting_cascade: els.tourStep2Active,
    outage3_viral_lockup: els.tourStep3Active,
    outage4_brigading_sort: els.tourStep4Active,
  };

  for (const card of els.tourCards) {
    const active = card.dataset.step === activeId;
    card.classList.toggle('active', active);
  }
  for (const btn of els.tourRunBtns) {
    const active = btn.dataset.step === activeId;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  }
  for (const [stepId, pill] of Object.entries(stepMap)) {
    pill.hidden = stepId !== activeId;
  }

  for (const mBtn of els.outageModeBtns) {
    mBtn.classList.toggle('active', mBtn.dataset.mode === STATE.outageViewMode);
  }
  els.stageBtnNaive.classList.toggle('is-selected', STATE.outageViewMode === 'naive');
  els.stageBtnFixed.classList.toggle('is-selected', STATE.outageViewMode === 'fixed');

  els.diffColNaive.classList.toggle('is-focused', STATE.outageViewMode === 'naive');
  els.diffColNaive.classList.toggle('is-dimmed', STATE.outageViewMode === 'fixed');
  els.diffColFixed.classList.toggle('is-focused', STATE.outageViewMode === 'fixed');
  els.diffColFixed.classList.toggle('is-dimmed', STATE.outageViewMode === 'naive');

  const stepCopy = copy.walkthrough.steps[activeId];
  const stepMeta = WALKTHROUGH_STEPS.find((s) => s.id === activeId);
  if (stepCopy) {
    els.outageBlockBreaksBody.textContent = stepCopy.whatBreaks;
    els.outageBlockLearnBody.textContent = stepCopy.whatYouLearn;
  }
  if (stepMeta) {
    els.outageSourceLinks.innerHTML = `<span class="source-links-label">${esc(copy.walkthrough.sourceModulesLabel)}</span>${stepMeta.sourceModules
      .map(
        (m) =>
          `<a class="source-chip" href="${esc(m.url)}" target="_blank" rel="noreferrer">${esc(m.label)} ↗</a>`,
      )
      .join('')}`;
  }

  // Clear previous deep-tab highlights
  const highlightTargets = [
    els.dualVerdictBox,
    els.caseInspectorCard,
    els.outboxLeakBanner,
    els.fiveProjectionsGrid,
    els.chaosChartCard,
    els.chaosTelemetryCard,
  ];
  for (const el of highlightTargets) {
    el.classList.remove('tour-highlight');
  }

  const out = STATE.tourOutcome;
  if (!out) return;

  els.walkthroughOutcomeTitle.textContent = out.headline[locale];
  els.walkthroughOutcomeBody.textContent = out.explanation[locale];
  els.walkthroughOutcomeChips.innerHTML = out.highlights[locale]
    .map((h) => `<span class="badge badge-blue">${esc(h)}</span>`)
    .join('');

  els.diffNaiveBadge.textContent = out.naive.badge[locale];
  els.diffNaiveSummary.textContent = out.naive.summary[locale];
  els.diffNaiveRows.innerHTML = renderDiffRows(out.naive.rows, locale);
  els.diffNaiveTrace.innerHTML = out.naive.trace[locale].map((l) => `<div>${esc(l)}</div>`).join('');

  els.diffFixedBadge.textContent = out.fixed.badge[locale];
  els.diffFixedSummary.textContent = out.fixed.summary[locale];
  els.diffFixedRows.innerHTML = renderDiffRows(out.fixed.rows, locale);
  els.diffFixedTrace.innerHTML = out.fixed.trace[locale].map((l) => `<div>${esc(l)}</div>`).join('');

  if (out.stepId === 'outage1_boolean_regex') {
    els.dualVerdictBox.classList.add('tour-highlight');
    els.caseInspectorCard.classList.add('tour-highlight');
  } else if (out.stepId === 'outage2_ghosting_cascade') {
    els.outboxLeakBanner.classList.add('tour-highlight');
    els.fiveProjectionsGrid.classList.add('tour-highlight');
  } else if (out.stepId === 'outage3_viral_lockup') {
    els.chaosChartCard.classList.add('tour-highlight');
    els.chaosTelemetryCard.classList.add('tour-highlight');
  }
}

async function setLocale(locale) {
  STATE.locale = locale === 'zh' ? 'zh' : 'en';
  const url = new URL(window.location.href);
  url.searchParams.set('lang', STATE.locale);
  window.history.replaceState({}, '', url);
  applyStaticTranslations();
  renderWalkthroughState();
  await renderActiveTab();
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
  const copy = t();
  const engine = STATE.engine;
  const bench = STATE.snapshot?.benchmarkReport;
  const leakReport = engine.propagator.auditZeroLeakage();

  let totalRejected = bench?.staleCallbacks.staleCallbacksRejected ?? 50;
  for (const mc of engine.store.moderationCases.values()) {
    totalRejected += mc.rejectedCallbacks.length;
  }

  els.kpiIntegrityLabel.textContent = copy.kpi.integrityLabel;
  els.kpiResurrections.textContent = copy.kpi.resurrectionsValue;
  els.kpiRejected.textContent = copy.kpi.rejectedSub(totalRejected);

  els.kpiRetractionLabel.textContent = copy.kpi.retractionLabel;
  if (leakReport.leaksDetected === 0) {
    els.kpiLeaks.textContent = copy.kpi.leaksCleanValue;
    els.kpiLeaks.style.color = 'var(--ink)';
    const p95 = bench?.retractionSla.retractionLatencyP95Ms ?? 0.02;
    els.kpiRetractionSla.textContent = copy.kpi.retractionCleanSub(p95);
  } else {
    els.kpiLeaks.textContent = copy.kpi.leaksPendingValue(leakReport.leaksDetected);
    els.kpiLeaks.style.color = 'var(--amber)';
    els.kpiRetractionSla.textContent = copy.kpi.retractionPendingSub;
  }

  els.kpiHotthreadLabel.textContent = copy.kpi.hotThreadLabel;
  const burst = STATE.chaos.burst ?? bench?.hotThread;
  if (burst) {
    els.kpiCoalesce.textContent = copy.kpi.coalesceValue(
      burst.totalConcurrentReads,
      burst.backendQueriesExecuted,
      burst.coalesceCollapsePct,
    );
    els.kpiShards.textContent = copy.kpi.shardsSub(burst.reconciliationDrift, burst.paginationSkipped);
  }

  els.kpiDualzoneLabel.textContent = copy.kpi.dualZoneLabel;
  const dual = bench?.dualLexiconAndManipulation;
  if (dual) {
    els.kpiNegatives.textContent = copy.kpi.negativesValue(dual.genuineNegativePreservedPct);
    els.kpiDualFp.textContent = copy.kpi.dualFpSub(
      dual.contentZoneFalsePositives,
      dual.commentZoneContainmentRecallPct,
    );
  }
}

function renderDualComparison() {
  const copy = t();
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
        <span class="badge">${esc(copy.gov.riskPrefix)} ${esc(evalRes.recommendedRiskTier)}</span>
      </div>
      <div class="muted">${
        evalRes.hits.length > 0
          ? `${esc(copy.gov.matchedPrefix)} <code class="mono">${esc(evalRes.hits.map((h) => `${h.ruleId} ("${h.matchedSpan}")`).join(', '))}</code>`
          : evalRes.exemptedHits.length > 0
            ? `${esc(copy.gov.exemptedPrefix)} <code class="mono">${esc(evalRes.exemptedHits.map((h) => h.exemptedBy ?? h.ruleId).join(', '))}</code>`
            : esc(copy.gov.cleanDiscourse)
      }</div>
      ${
        evalRes.redactedPreview !== body.trim()
          ? `<div class="muted" style="margin-top:4px;">${esc(copy.gov.redactedPreviewPrefix)} <code class="mono">${esc(evalRes.redactedPreview)}</code></div>`
          : ''
      }
    </div>
  `;

  els.dualVerdictBox.innerHTML =
    renderZone(copy.gov.contentZoneTitle, contentEval) +
    renderZone(copy.gov.commentZoneTitle, commentEval);
}

async function renderGovernanceTab() {
  const copy = t();
  const engine = STATE.engine;
  const targetVal = els.govTargetSelect.value || 'place:poi_harbor_noodle';
  const [targetType, targetId] = targetVal.split(':');
  const sortMode = els.threadSortSelect.value;
  const showHidden = els.toggleShowHidden.checked;

  renderDualComparison();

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
      : `<div class="muted">${esc(copy.gov.emptyThread)}</div>`;

  renderCaseInspector();
}

function renderCommentCard(comment, modCase, _relation, counters, replies, sortScore) {
  const copy = t();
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
        <span class="mono muted">${sortScore > 0 ? `${esc(copy.gov.scorePrefix)} ${sortScore.toFixed(3)}` : esc(copy.gov.unranked)}</span>
      </div>
      <div class="chip-row">
        <span class="badge ${lifecycleBadgeClass(modCase.lifecycle)}">lifecycle: ${esc(modCase.lifecycle)}</span>
        <span class="badge ${lifecycleBadgeClass(modCase.visibility)}">visibility: ${esc(modCase.visibility)}</span>
        <span class="badge ${modCase.riskTier === 'high' || modCase.riskTier === 'critical' ? 'state-rejected' : ''}">risk: ${esc(modCase.riskTier)}</span>
        ${modCase.appealStatus !== 'none' ? `<span class="badge badge-indigo">appeal: ${esc(modCase.appealStatus)}</span>` : ''}
        ${extChips.join('')}
      </div>
      <p class="comment-body">${esc(comment.body)}</p>
      <div class="action-strip" style="margin-bottom:0;">
        <button class="btn-sm act-inspect" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.inspect)}</button>
        <button class="btn-sm act-helpful" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.helpful(counters.helpfulCount))}</button>
        <button class="btn-sm act-edit" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.edit)}</button>
        <button class="btn-sm act-dispute" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.dispute)}</button>
        ${
          modCase.lifecycle === 'folded' || modCase.lifecycle === 'author_only_shadow' || modCase.lifecycle === 'hidden' || modCase.lifecycle === 'removed_by_policy'
            ? `<button class="btn-sm act-appeal" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.appeal)}</button>`
            : ''
        }
        ${
          modCase.lifecycle !== 'deleted_by_user'
            ? `<button class="btn-sm act-delete" type="button" data-id="${esc(comment.id)}">${esc(copy.gov.actions.delete)}</button>`
            : ''
        }
      </div>
      ${replyHtml}
    </article>
  `;
}

function renderCaseInspector() {
  const copy = t();
  const engine = STATE.engine;
  const comment = engine.store.comments.get(STATE.selectedCommentId);
  const modCase = engine.store.moderationCases.get(STATE.selectedCommentId);
  if (!comment || !modCase) {
    els.inspectorCommentId.textContent = copy.gov.selectCommentPlaceholder;
    els.caseInspectorSummary.innerHTML = '';
    els.caseTransitionLog.innerHTML = '';
    return;
  }

  els.inspectorCommentId.textContent = `${comment.id} @ v${comment.version} (${comment.revisions.length} ${copy.gov.revUnit})`;
  els.caseInspectorSummary.innerHTML = `
    <span class="badge ${lifecycleBadgeClass(modCase.lifecycle)}">${esc(modCase.lifecycle)}</span>
    <span class="badge ${lifecycleBadgeClass(modCase.visibility)}">${esc(modCase.visibility)}</span>
    <span class="badge badge-cyan">scope: ${esc(modCase.policyScope)}</span>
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
        <span class="badge ${e.accepted ? 'state-public' : 'state-rejected'}">${esc(e.accepted ? copy.gov.logAccepted : copy.gov.logBlocked)}</span>
        [v${e.objectVersion}] ${esc(e.fromLifecycle ?? 'null')} <span class="transition-arrow">&rarr;</span> ${esc(e.toLifecycle)}
        (${esc(e.toVisibility)}) &middot; actor=${esc(e.actorId)} &middot; reason=${esc(e.reasonCode)}
        ${e.rejectionReason ? `<br/><em>${esc(e.rejectionReason)}</em>` : ''}
      </div>`,
    )
    .join('');
}

function renderOutboxTab() {
  const copy = t();
  const engine = STATE.engine;
  const prop = engine.propagator;
  const leak = prop.auditZeroLeakage();

  els.outboxLeakBanner.className = `status-banner ${leak.clean ? 'clean' : 'warn'}`;
  els.outboxLeakText.textContent = leak.clean
    ? copy.outbox.cleanBanner
    : copy.outbox.warnBanner(leak.leaksDetected, leak.details[0] ?? '');
  const lastSeq = engine.store.outboxEvents[engine.store.outboxEvents.length - 1]?.seq ?? 0;
  els.outboxSeqBadge.textContent = `${copy.outbox.seqPrefix}${lastSeq}`;

  const cPoi = engine.store.comments.get('c_poi_wait_20');
  const cPoiCase = engine.store.moderationCases.get('c_poi_wait_20');
  const targetLabelText = cPoi
    ? `c_poi_wait_20 @ v${cPoi.version} (${cPoiCase?.lifecycle ?? 'unknown'})`
    : 'c_poi_wait_20';
  els.outboxMutationTitle.innerHTML = `${esc(copy.outbox.mutationTitlePrefix)}<code class="mono" id="outbox-target-label">${esc(targetLabelText)}</code>${esc(copy.outbox.mutationTitleSuffix)}`;

  // Render live search check
  const query = els.outboxSearchInput.value.trim();
  const hits = query ? prop.searchIndex.search(query, 'poi_harbor_noodle') : [];
  els.outboxSearchResults.textContent =
    hits.length === 0
      ? copy.outbox.searchZero(query)
      : copy.outbox.searchHits(
          query,
          hits.length,
          hits.map((h) => `${h.doc.commentId}@v${h.doc.objectVersion}`).join(', '),
        );

  const harborSummary = prop.aiSummaries.summaries.get('place:poi_harbor_noodle');
  const landmarkNotif = prop.notificationPreviews.previews.get('c_poi_wait_20');
  const countersSnap = engine.counters.getCounters('thread', 'c_poi_wait_20');
  const pCopy = copy.outbox.projections;

  const cardsData = [
    {
      proj: prop.readCache,
      title: pCopy.readCacheTitle,
      detail: pCopy.readCacheDetail(
        prop.readCache.activeVisibleComments.size,
        engine.readService.stats.cacheInvalidations,
      ),
      snippet: prop.readCache.activeVisibleComments.has('c_poi_wait_20')
        ? pCopy.readCacheCached(prop.readCache.activeVisibleComments.get('c_poi_wait_20').body.slice(0, 38))
        : pCopy.readCacheEvicted,
    },
    {
      proj: prop.counterProjection,
      title: pCopy.countersTitle,
      detail: pCopy.countersDetail(countersSnap.helpfulCount, countersSnap.replyCount),
      snippet: pCopy.countersSnippet(countersSnap.quarantinedCount),
    },
    {
      proj: prop.notificationPreviews,
      title: pCopy.notifTitle,
      detail: pCopy.notifDetail(prop.notificationPreviews.previews.size),
      snippet: landmarkNotif
        ? `[${landmarkNotif.status}] ${landmarkNotif.previewText.slice(0, 56)}`
        : pCopy.notifNone,
    },
    {
      proj: prop.searchIndex,
      title: pCopy.searchTitle,
      detail: pCopy.searchDetail(prop.searchIndex.docs.size),
      snippet: prop.searchIndex.docs.has('c_poi_wait_20')
        ? pCopy.searchIndexed(prop.searchIndex.docs.get('c_poi_wait_20').objectVersion)
        : pCopy.searchScrubbed,
    },
    {
      proj: prop.aiSummaries,
      title: pCopy.aiTitle,
      detail: pCopy.aiDetail(harborSummary?.status ?? 'none', harborSummary?.recomputeCount ?? 0),
      snippet: harborSummary
        ? pCopy.aiCitations(
            harborSummary.citations.map((c) => `${c.commentId}@v${c.objectVersion}`).join(', ') ||
              pCopy.aiNoCitations,
          )
        : pCopy.aiNone,
    },
  ];

  els.fiveProjectionsGrid.innerHTML = cardsData
    .map(
      ({ proj, title, detail, snippet }) => `
      <div class="projection-card ${proj.paused ? 'paused' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
          <strong style="font-size:12px;">${esc(title)}</strong>
          <span class="badge ${proj.paused ? 'badge-amber' : 'badge-accent'}">${proj.paused ? esc(pCopy.pausedBadge(proj.pendingQueue.length)) : esc(pCopy.liveBadge)}</span>
        </div>
        <div class="muted" style="font-size:11.5px;">${esc(detail)}</div>
        <div class="mono" style="font-size:11px; background:var(--surface-subtle); padding:5px 7px; border-radius:6px; border:1px solid var(--border);">${esc(snippet)}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:auto;">
          <span class="mono muted" style="font-size:10.5px;">${esc(pCopy.statsLine(proj.processedCount, proj.droppedStaleCount))}</span>
          <button class="btn-sm toggle-pause-proj" type="button" data-proj="${esc(proj.name)}">${proj.paused ? esc(pCopy.flushBtn) : esc(pCopy.pauseBtn)}</button>
        </div>
      </div>`,
    )
    .join('');

  const latest = [...engine.store.outboxEvents].reverse().slice(0, 14);
  els.outboxEventsTbody.innerHTML = latest
    .map(
      (evt) => `
      <tr>
        <td class="mono">#${evt.seq}</td>
        <td class="mono">${esc(evt.eventId)}</td>
        <td class="mono">${esc(evt.commentId)}@v${evt.objectVersion}</td>
        <td><span class="badge ${evt.retractionScope === 'full_retract' ? 'state-retracted' : evt.retractionScope === 'recompute_update' ? 'state-shadow' : 'badge-cyan'}">${esc(evt.eventType)}</span></td>
        <td class="mono">${esc(evt.retractionScope)}</td>
        <td class="muted">${esc(evt.payload.reasonCode ?? evt.payload.body?.slice(0, 48) ?? evt.payload.reactionType ?? '—')}</td>
      </tr>`,
    )
    .join('');
}

function renderChaosTab() {
  const copy = t();
  const bench = STATE.snapshot?.benchmarkReport;
  const burst = STATE.chaos.burst ?? bench.hotThread;
  const fuzz = STATE.chaos.fuzz ?? bench.staleCallbacks;
  const brigade = STATE.chaos.brigading ?? bench.dualLexiconAndManipulation;
  const engine = STATE.engine;

  els.chaosCircuitBadge.textContent = copy.chaos.circuitLabel(engine.circuitBreaker.state);
  els.chaosCircuitBadge.className = `badge ${engine.circuitBreaker.state === 'open' ? 'state-rejected' : 'state-public'}`;
  els.chaosBurstHeadline.textContent = copy.chaos.burstHeadline(
    burst.totalConcurrentReads,
    burst.backendQueriesExecuted,
    burst.coalesceCollapsePct,
  );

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

  let svg = `<rect x="24" y="6" width="558" height="40" rx="8" fill="#eef2ff" stroke="#c7d2fe"/>`;
  svg += `<text x="36" y="30" font-size="11" font-weight="700" fill="#4338ca">${esc(copy.chaos.svgBanner(burst.totalConcurrentReads, burst.backendQueriesExecuted, burst.coalesceCollapsePct))}</text>`;
  svg += `<text x="570" y="30" text-anchor="end" font-size="10.5" font-family="monospace" fill="#334155">${esc(copy.chaos.svgLatency(burst.readLatencyP95Ms))}</text>`;
  svg += `<line x1="${padL}" y1="${h - padB}" x2="${w - 16}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1"/>`;
  svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1"/>`;
  shards.forEach((val, idx) => {
    const bh = Math.round((val / maxVal) * (chartH - 18));
    const x = padL + idx * barW + 10;
    const y = h - padB - bh;
    const bw = Math.max(18, barW - 20);
    svg += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="#0284C7" opacity="0.92"/>`;
    svg += `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${val}</text>`;
    svg += `<text x="${x + bw / 2}" y="${h - 11}" text-anchor="middle" font-size="11" font-family="monospace" fill="#5b6b82">S${idx}</text>`;
  });
  els.chartChaosShards.innerHTML = svg;

  const isZh = STATE.locale === 'zh';
  const rows = [
    [
      copy.chaos.rows.singleFlight,
      isZh
        ? `${burst.totalConcurrentReads} 并发 → ${burst.backendQueriesExecuted} 查询 (${burst.coalesceCollapsePct}%)`
        : `${burst.totalConcurrentReads} concurrent -> ${burst.backendQueriesExecuted} query (${burst.coalesceCollapsePct}%)`,
      `p95 ${burst.readLatencyP95Ms} ms`,
    ],
    [
      copy.chaos.rows.shardDrift,
      isZh
        ? `${burst.reactionWritesAttempted} 次写入 (去重 ${burst.idempotentDuplicatesIgnored} 次)`
        : `${burst.reactionWritesAttempted} writes (${burst.idempotentDuplicatesIgnored} retries ignored)`,
      isZh ? `漂移 = ${burst.reconciliationDrift}` : `drift = ${burst.reconciliationDrift}`,
    ],
    [
      copy.chaos.rows.cursorPagination,
      isZh
        ? `${burst.paginationDuplicates} 重复 / ${burst.paginationSkipped} 漏条`
        : `${burst.paginationDuplicates} duplicates / ${burst.paginationSkipped} skipped`,
      isZh ? '稳定复合游标 (score, id)' : 'Stable (score, id)',
    ],
    [
      copy.chaos.rows.staleFuzz,
      isZh
        ? `${fuzz.staleCallbacksRejected}/${fuzz.staleCallbacksFired} 旧 v1 拦截`
        : `${fuzz.staleCallbacksRejected}/${fuzz.staleCallbacksFired} stale v1 blocked`,
      isZh ? `${fuzz.staleResurrections} 次复活` : `${fuzz.staleResurrections} resurrections`,
    ],
    [
      copy.chaos.rows.brigading,
      isZh
        ? `刷评=${brigade.brigadingDetected} · 聚簇=${brigade.nearDuplicateClustersFound}`
        : `Brigading=${brigade.brigadingDetected} · Clusters=${brigade.nearDuplicateClustersFound}`,
      '3-gram Jaccard + 64-bit SimHash',
    ],
    [
      copy.chaos.rows.voteRing,
      isZh
        ? `隔离 ${brigade.voteRingAccountsQuarantined} 个互赞账号`
        : `${brigade.voteRingAccountsQuarantined} accounts quarantined`,
      isZh
        ? `剥离 ${brigade.quarantinedReactionsStripped} 票`
        : `${brigade.quarantinedReactionsStripped} votes stripped`,
    ],
    [
      copy.chaos.rows.circuitState,
      isZh
        ? `状态: ${engine.circuitBreaker.state.toUpperCase()}`
        : `State: ${engine.circuitBreaker.state.toUpperCase()}`,
      isZh
        ? `高风险闭锁: ${engine.circuitBreaker.degradedHighRiskHoldCount} · 低风险异步: ${engine.circuitBreaker.degradedLowRiskBypassCount}`
        : `High-risk held: ${engine.circuitBreaker.degradedHighRiskHoldCount} · Low-risk async: ${engine.circuitBreaker.degradedLowRiskBypassCount}`,
    ],
  ];

  const [h1, h2, h3] = copy.chaos.telemetryHeaders;
  els.chaosTelemetryGrid.innerHTML = `
    <table>
      <thead><tr><th>${esc(h1)}</th><th>${esc(h2)}</th><th>${esc(h3)}</th></tr></thead>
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
  const copy = t();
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

  els.metricsStageBadge.textContent = copy.metrics.stageUnlocked(activeReport.highestUnlockedStage);
  els.metricsGuardrailOverall.textContent = activeReport.allGuardrailsHealthy
    ? copy.metrics.allHealthy
    : copy.metrics.violationBlocks;
  els.metricsGuardrailOverall.className = `badge ${activeReport.allGuardrailsHealthy ? 'state-public' : 'state-rejected'}`;

  const maxCes = Math.max(healthy.naiveCes.score, activeReport.naiveCes.score, 100);
  const cesBarA = Math.round((healthy.naiveCes.score / maxCes) * 125);
  const cesBarB = Math.round((activeReport.naiveCes.score / maxCes) * 125);
  const resMax = Math.max(healthy.northStar.confirmedResolvedDiscussions, activeReport.northStar.confirmedResolvedDiscussions, 3);
  const resBarA = Math.round((healthy.northStar.confirmedResolvedDiscussions / resMax) * 125);
  const resBarB = Math.round((activeReport.northStar.confirmedResolvedDiscussions / resMax) * 125);

  els.chartMetricsCompare.innerHTML = `
    <line x1="40" y1="172" x2="555" y2="172" stroke="#cbd5e1" stroke-width="1"/>
    <rect x="85" y="${172 - cesBarA}" width="58" height="${cesBarA}" rx="5" fill="#64748b"/>
    <text x="114" y="${166 - cesBarA}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">CES ${healthy.naiveCes.score}</text>
    <rect x="160" y="${172 - cesBarB}" width="58" height="${cesBarB}" rx="5" fill="${activeReport.allGuardrailsHealthy ? '#0284C7' : '#b91c1c'}"/>
    <text x="189" y="${166 - cesBarB}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">CES ${activeReport.naiveCes.score}</text>
    <text x="151" y="192" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">${esc(copy.metrics.svgNaiveCes)}</text>

    <rect x="345" y="${172 - resBarA}" width="58" height="${resBarA}" rx="5" fill="#4F46E5"/>
    <text x="374" y="${166 - resBarA}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${healthy.northStar.confirmedResolvedDiscussions} ${esc(copy.metrics.svgResolvedUnit)}</text>
    <rect x="420" y="${172 - resBarB}" width="58" height="${resBarB}" rx="5" fill="#0284C7"/>
    <text x="449" y="${166 - resBarB}" text-anchor="middle" font-size="11" font-family="monospace" fill="#0f172a">${activeReport.northStar.confirmedResolvedDiscussions} ${esc(copy.metrics.svgResolvedUnit)}</text>
    <text x="411" y="192" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">${esc(copy.metrics.svgNorthStar)}</text>
  `;

  els.metricsStagesList.innerHTML = activeReport.stages
    .map((st) => {
      const stName = localizeStageName(st.stage, st.name, STATE.locale);
      const blockers = st.blockingReasons.map((b) => localizeBlocker(b, STATE.locale));
      return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 9px; border:1px solid ${st.passed ? 'var(--public-border)' : 'var(--red-border)'}; border-radius:7px; background:${st.passed ? 'var(--public-bg)' : 'var(--red-bg)'};">
        <div>
          <strong style="font-size:12px;">${esc(stName)}</strong>
          ${blockers.length > 0 ? `<div class="muted" style="color:var(--red); font-size:11px;">${esc(copy.metrics.blockedPrefix)} ${esc(blockers.join('; '))}</div>` : ''}
        </div>
        <span class="badge ${st.passed ? 'state-public' : 'state-rejected'}">${st.passed ? esc(copy.metrics.passBadge) : esc(copy.metrics.blockedBadge)}</span>
      </div>`;
    })
    .join('');

  els.metricsGuardrailsTbody.innerHTML = activeReport.guardrails
    .map((g) => {
      const loc = localizeGuardrail(g, STATE.locale);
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
          <td><strong>${esc(loc.label)}</strong></td>
          <td class="mono">${esc(fmtVal)}</td>
          <td class="mono">${esc(fmtThr)}</td>
          <td><span class="badge ${g.passed ? 'state-public' : 'state-rejected'}">${g.passed ? esc(copy.metrics.passBadge) : esc(copy.metrics.failBadge)}</span></td>
          <td class="muted">${esc(loc.explanation)}</td>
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
      (tItem) =>
        `<option value="${esc(tItem.targetType)}:${esc(tItem.targetId)}">[${esc(tItem.surface)}] ${esc(tItem.title)}</option>`,
    )
    .join('');
}

async function triggerTourStep(stepId, options = {}) {
  const { modeOverride, switchTab = false } = options;
  STATE.activeTourStep = stepId;
  if (modeOverride) {
    STATE.outageViewMode = modeOverride;
  }
  const { engine, outcome } = await runWalkthroughStep(stepId, STATE.engine);
  STATE.engine = engine;
  STATE.tourOutcome = outcome;

  if (outcome.selectedCommentId) {
    STATE.selectedCommentId = outcome.selectedCommentId;
  }
  if (stepId === 'outage1_boolean_regex') {
    const p = t().gov.presets.antifraud_content;
    els.govTargetSelect.value = 'place:poi_harbor_noodle';
    els.govAuthorTier.value = 'newcomer';
    els.govAuthorName.value = 'RefundHelper_Tour';
    els.govBodyInput.value = p.body;
    els.toggleShowHidden.checked = true;
  }
  if (outcome.searchQuery) {
    els.outboxSearchInput.value = outcome.searchQuery;
  }
  if (outcome.metrics.burstResult) {
    STATE.chaos.burst = outcome.metrics.burstResult;
  }
  if (outcome.metrics.fuzzResult) {
    STATE.chaos.fuzz = outcome.metrics.fuzzResult;
  }
  if (outcome.metrics.manipulationResult) {
    STATE.chaos.brigading = outcome.metrics.manipulationResult;
  }
  if (stepId === 'outage4_brigading_sort') {
    STATE.metricsScenario = 'ces_trap';
  }

  renderWalkthroughState();
  if (switchTab) {
    setActiveTab(outcome.targetTab);
    const panel = document.getElementById(`panel-${outcome.targetTab}`);
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    setActiveTab(outcome.targetTab);
  }
}

function attachListeners() {
  els.langEnBtn.addEventListener('click', () => setLocale('en'));
  els.langZhBtn.addEventListener('click', () => setLocale('zh'));

  els.snippetTabImport.addEventListener('click', () => {
    STATE.snippetMode = 'import';
    els.snippetCopyBtn.classList.remove('copied');
    renderSnippetBar();
  });
  els.snippetTabCli.addEventListener('click', () => {
    STATE.snippetMode = 'cli';
    els.snippetCopyBtn.classList.remove('copied');
    renderSnippetBar();
  });
  let copyTimer = null;
  els.snippetCopyBtn.addEventListener('click', () => {
    const text = SNIPPETS[STATE.snippetMode];
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    els.snippetCopyBtn.classList.add('copied');
    els.snippetCopyBtn.textContent = t().snippet.copiedBtn;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      els.snippetCopyBtn.classList.remove('copied');
      els.snippetCopyBtn.textContent = t().snippet.copyBtn;
    }, 1800);
  });

  for (const mBtn of els.outageModeBtns) {
    mBtn.addEventListener('click', () => {
      STATE.outageViewMode = mBtn.dataset.mode || 'compare';
      renderWalkthroughState();
    });
  }
  els.stageBtnNaive.addEventListener('click', () => {
    triggerTourStep(STATE.activeTourStep || 'outage1_boolean_regex', { modeOverride: 'naive' });
  });
  els.stageBtnFixed.addEventListener('click', () => {
    triggerTourStep(STATE.activeTourStep || 'outage1_boolean_regex', { modeOverride: 'fixed' });
  });
  els.stageBtnDeepTab.addEventListener('click', () => {
    const targetTab = STATE.tourOutcome?.targetTab || 'governance';
    setActiveTab(targetTab);
    const panel = document.getElementById(`panel-${targetTab}`);
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  for (const card of els.tourCards) {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      triggerTourStep(card.dataset.step);
    });
  }
  for (const btn of els.tourRunBtns) {
    btn.addEventListener('click', () => triggerTourStep(btn.dataset.step));
  }

  for (const btn of els.tabs) {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  }

  els.resetBtn.addEventListener('click', async () => {
    STATE.engine = await createSeededEngine();
    STATE.selectedCommentId = 'c_poi_wait_20';
    STATE.chaos.outageLog = [];
    STATE.outageViewMode = 'compare';
    await triggerTourStep('outage1_boolean_regex', { modeOverride: 'compare' });
  });

  document.querySelectorAll('.gov-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const presetKey = btn.dataset.preset;
      const meta = PRESET_TARGETS[presetKey];
      const copyPreset = t().gov.presets[presetKey];
      if (!meta || !copyPreset) return;
      els.govTargetSelect.value = meta.target;
      els.govAuthorTier.value = meta.tier;
      els.govAuthorName.value = copyPreset.author;
      els.govBodyInput.value = copyPreset.body;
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
        STATE.locale === 'zh'
          ? `[熔断开启] 高风险新号 → ${rHigh.moderationCase.lifecycle}；第2条 → ${rHigh2.moderationCase.lifecycle}；核验低风险 → ${rLow.moderationCase.lifecycle} (${rLow.screening.degradationPolicyApplied})`
          : `[OUTAGE OPEN] High-risk newcomer -> ${rHigh.moderationCase.lifecycle}; 2nd -> ${rHigh2.moderationCase.lifecycle}; Verified low-risk -> ${rLow.moderationCase.lifecycle} (${rLow.screening.degradationPolicyApplied})`,
      );
    } else {
      engine.circuitBreaker.reset();
      STATE.chaos.outageLog.unshift(
        STATE.locale === 'zh'
          ? '[故障恢复] 分类器已恢复健康；熔断器重置为 CLOSED。'
          : '[RECOVERED] Classifier healthy; circuit breaker CLOSED.',
      );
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
  STATE.locale = resolveLocale(window.location.search);
  const res = await fetch('./data/seed-snapshot.json');
  STATE.snapshot = await res.json();
  STATE.engine = await createSeededEngine();
  populateTargetSelect();
  applyStaticTranslations();
  attachListeners();

  const params = new URL(window.location.href).searchParams;
  const urlTab = params.get('tab');
  const urlOutage = params.get('outage');
  const tabToOutage = {
    governance: 'outage1_boolean_regex',
    outbox: 'outage2_ghosting_cascade',
    chaos: 'outage3_viral_lockup',
    metrics: 'outage4_brigading_sort',
  };
  const initialStep =
    urlOutage === '1'
      ? 'outage1_boolean_regex'
      : urlOutage === '2'
        ? 'outage2_ghosting_cascade'
        : urlOutage === '3'
          ? 'outage3_viral_lockup'
          : urlOutage === '4'
            ? 'outage4_brigading_sort'
            : (tabToOutage[urlTab || 'governance'] || 'outage1_boolean_regex');

  await triggerTourStep(initialStep, { modeOverride: 'compare' });
  if (urlTab) {
    setActiveTab(urlTab);
  }
}

await init();
