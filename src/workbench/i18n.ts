export type Locale = 'en' | 'zh';

export interface PresetCopy {
  label: string;
  author: string;
  body: string;
}

export interface WalkthroughStepCopy {
  badge: string;
  title: string;
  summary: string;
  cta: string;
  runningCta: string;
  activeBadge: string;
}

export interface WorkbenchCopy {
  htmlLang: string;
  pageTitle: string;
  topbar: {
    versionBadge: string;
    subtitle: string;
    resetBtn: string;
    githubRepo: string;
    landscape: string;
    projectStory: string;
    langLabelEn: string;
    langLabelZh: string;
  };
  positioning: {
    eyebrow: string;
    whatTitle: string;
    whatBody: string;
    boundaryTitle: string;
    boundaryBody: string;
    notTitle: string;
    notBodyPrefix: string;
    notLinkText: string;
    notBodySuffix: string;
  };
  snippet: {
    title: string;
    hint: string;
    tabImport: string;
    tabCli: string;
    copyBtn: string;
    copiedBtn: string;
  };
  walkthrough: {
    headerTitle: string;
    headerSub: string;
    dismissBtn: string;
    steps: {
      step1_dual_lexicon: WalkthroughStepCopy;
      step2_retraction_cascade: WalkthroughStepCopy;
      step3_viral_stale_race: WalkthroughStepCopy;
    };
  };
  kpi: {
    integrityLabel: string;
    resurrectionsValue: string;
    rejectedSub: (count: number) => string;
    retractionLabel: string;
    leaksCleanValue: string;
    leaksPendingValue: (count: number) => string;
    retractionCleanSub: (p95: number) => string;
    retractionPendingSub: string;
    hotThreadLabel: string;
    coalesceValue: (reads: number, queries: number, pct: number) => string;
    shardsSub: (drift: number, skips: number) => string;
    dualZoneLabel: string;
    negativesValue: (pct: number) => string;
    dualFpSub: (fp: number, recall: number) => string;
  };
  tabs: {
    governance: string;
    outbox: string;
    chaos: string;
    metrics: string;
  };
  gov: {
    composerTitle: string;
    classifierBadge: string;
    presets: {
      negative_poi: PresetCopy;
      antifraud_content: PresetCopy;
      scam_comment: PresetCopy;
      obfuscated_pii: PresetCopy;
    };
    targetLabel: string;
    authorTierLabel: string;
    authorTiers: {
      trusted_local: string;
      regular: string;
      newcomer: string;
      official: string;
    };
    authorNameLabel: string;
    bodyLabel: string;
    submitBtn: string;
    compareBtn: string;
    staleRaceBtn: string;
    contentZoneTitle: string;
    commentZoneTitle: string;
    matchedPrefix: string;
    exemptedPrefix: string;
    cleanDiscourse: string;
    redactedPreviewPrefix: string;
    riskPrefix: string;
    inspectorTitle: string;
    selectCommentPlaceholder: string;
    threadTitle: string;
    sortLabel: string;
    sortOptions: {
      evidence: string;
      top: string;
      newest: string;
      resolved: string;
    };
    inspectHiddenLabel: string;
    emptyThread: string;
    unranked: string;
    scorePrefix: string;
    revUnit: string;
    actions: {
      inspect: string;
      helpful: (n: number) => string;
      edit: string;
      dispute: string;
      appeal: string;
      delete: string;
    };
    logAccepted: string;
    logBlocked: string;
  };
  outbox: {
    cleanBanner: string;
    warnBanner: (count: number, firstDetail: string) => string;
    seqPrefix: string;
    mutationTitlePrefix: string;
    mutationTitleSuffix: string;
    watermarkBadge: string;
    editBtn: string;
    deleteBtn: string;
    disputeBtn: string;
    staleReplayBtn: string;
    flushAllBtn: string;
    searchLabel: string;
    searchPlaceholder: string;
    searchBtn: string;
    searchZero: (q: string) => string;
    searchHits: (q: string, count: number, ids: string) => string;
    projections: {
      readCacheTitle: string;
      readCacheDetail: (visible: number, invalidations: number) => string;
      readCacheCached: (snippet: string) => string;
      readCacheEvicted: string;
      countersTitle: string;
      countersDetail: (helpful: number, replies: number) => string;
      countersSnippet: (quarantined: number) => string;
      notifTitle: string;
      notifDetail: (count: number) => string;
      notifNone: string;
      searchTitle: string;
      searchDetail: (count: number) => string;
      searchIndexed: (ver: number) => string;
      searchScrubbed: string;
      aiTitle: string;
      aiDetail: (status: string, recomputes: number) => string;
      aiCitations: (cits: string) => string;
      aiNone: string;
      aiNoCitations: string;
      liveBadge: string;
      pausedBadge: (pending: number) => string;
      pauseBtn: string;
      flushBtn: string;
      statsLine: (processed: number, dropped: number) => string;
    };
    ledgerTitle: string;
    ledgerSub: string;
    headers: {
      seq: string;
      eventId: string;
      commentVer: string;
      eventType: string;
      scope: string;
      payload: string;
    };
  };
  chaos: {
    controlsTitle: string;
    circuitLabel: (state: string) => string;
    burstBtn: string;
    brigadeBtn: string;
    outageBtn: string;
    fuzzBtn: string;
    chartTitle: string;
    burstHeadline: (reads: number, queries: number, pct: number) => string;
    legendShards: string;
    legendReads: string;
    svgBanner: (reads: number, queries: number, pct: number) => string;
    svgLatency: (p95: number) => string;
    telemetryTitle: string;
    telemetryBadge: string;
    telemetryHeaders: [string, string, string];
    rows: {
      singleFlight: string;
      shardDrift: string;
      cursorPagination: string;
      staleFuzz: string;
      brigading: string;
      voteRing: string;
      circuitState: string;
    };
  };
  metrics: {
    title: string;
    scenarios: {
      healthy: string;
      ces_trap: string;
      neg_suppress: string;
    };
    formulaPrefix: string;
    formulaSuffix: string;
    compareTitle: string;
    stageUnlocked: (stage: number) => string;
    stagesTitle: string;
    guardrailsTitle: string;
    allHealthy: string;
    violationBlocks: string;
    headers: [string, string, string, string, string];
    svgNaiveCes: string;
    svgNorthStar: string;
    svgResolvedUnit: string;
    passBadge: string;
    failBadge: string;
    blockedBadge: string;
    blockedPrefix: string;
  };
}

export function resolveLocale(search?: string): Locale {
  const rawSearch =
    search !== undefined
      ? search
      : typeof globalThis !== 'undefined' && 'location' in globalThis && globalThis.location
        ? globalThis.location.search
        : '';
  const params = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch);
  const lang = (params.get('lang') ?? '').trim().toLowerCase();
  if (lang === 'zh' || lang === 'zh-cn' || lang === 'zh_cn') {
    return 'zh';
  }
  return 'en';
}

export const WORKBENCH_COPY: Record<Locale, WorkbenchCopy> = {
  en: {
    htmlLang: 'en',
    pageTitle: 'comment-101-engine — Governance, Dual-Lexicon & Retraction Outbox Workbench',
    topbar: {
      versionBadge: 'v1.2.0',
      subtitle:
        'Non-boolean versioned moderation state machine, Content-Zone vs Comment-Zone risk lexicons, hot-thread single-flight shield, and 5-projection retraction outbox.',
      resetBtn: 'Reset Seed',
      githubRepo: 'GitHub Repo',
      landscape: 'Landscape',
      projectStory: 'Project Story',
      langLabelEn: 'EN',
      langLabelZh: '中文',
    },
    positioning: {
      eyebrow: 'Positioning & Production Adaptation Boundary',
      whatTitle: 'What This Is',
      whatBody:
        'An executable reference architecture and failure-mode simulator for mid/large UGC comment platforms (merchant reviews, POIs, commerce feeds, Q&A communities), implementing the 5-chapter Comment Systems 101 series.',
      boundaryTitle: 'Production Adaptation Boundary',
      boundaryBody:
        'Its pure-TypeScript core modules (12-state optimistic-locked moderation machine, dual-zone lexicons, single-flight coalescing, 8-shard counters, monotonic outbox) reflect real production contracts you can lift into services; this repo runs on in-memory simulated storage without Kafka/Redis/SQL so you can chaos-test all 4 failure modes locally in milliseconds.',
      notTitle: 'What It Is NOT',
      notBodyPrefix:
        'Not a drop-in personal blog widget or forum portal. Looking for an anonymous comment box for an Astro personal blog? Use ',
      notLinkText: 'd1-anon-comments',
      notBodySuffix: ' instead.',
    },
    snippet: {
      title: 'Adoptable Engine & CLI',
      hint: 'Zero runtime deps · Node >= 24 · ESM + .d.ts',
      tabImport: 'TS Import',
      tabCli: 'npx Bench / Eval',
      copyBtn: 'Copy',
      copiedBtn: 'Copied ✓',
    },
    walkthrough: {
      headerTitle: '3-Minute Guided Tour · 4 Production Pitfalls of Mid/Large Comment Systems',
      headerSub: 'Click any scenario card to execute it live in the browser engine and inspect the resulting state.',
      dismissBtn: 'Clear highlight',
      steps: {
        step1_dual_lexicon: {
          badge: 'Step 1 · Dual-Zone Lexicon',
          title: 'Article Quote Allowed vs Comment Lure Shadowed',
          summary:
            'See why an anti-scam notice quoting a WeChat refund script stays public in Content Zone, while the exact same lure in a comment is shadowed.',
          cta: 'Run Step 1 ▶',
          runningCta: 'Running...',
          activeBadge: 'Active Scenario',
        },
        step2_retraction_cascade: {
          badge: 'Step 2 · 5-Projection Retraction',
          title: 'Edit / Delete Review → Zero Leaks Across 5 Consumers',
          summary:
            'Mutate & retract c_poi_wait_20 and watch Read Cache/Recs, Sharded Counters, Notification Previews, Search Index, and AI/GEO Citations purge stale claims.',
          cta: 'Run Step 2 ▶',
          runningCta: 'Running...',
          activeBadge: 'Active Scenario',
        },
        step3_viral_stale_race: {
          badge: 'Step 3 · Viral Spike & Stale Race',
          title: '500× Read Collapse & Stale v1 Callback Rejection',
          summary:
            'Coalesce 500 concurrent reads into 1 backend query (99.8%) and block 50/50 delayed v1 ML callbacks with optimistic expectedVersion.',
          cta: 'Run Step 3 ▶',
          runningCta: 'Running...',
          activeBadge: 'Active Scenario',
        },
      },
    },
    kpi: {
      integrityLabel: 'Version & Callback Integrity',
      resurrectionsValue: '0 Stale Resurrections',
      rejectedSub: (count) => `${count} stale/invalid callbacks rejected · 12-state matrix`,
      retractionLabel: '5-Projection Retraction SLA',
      leaksCleanValue: '0 Stale GEO/Notif Leaks',
      leaksPendingValue: (count) => `${count} Pending/Lag Leaks`,
      retractionCleanSub: (p95) => `p95 ${p95} ms · 5/5 projections synced`,
      retractionPendingSub: 'Paused projection queue awaiting flush',
      hotThreadLabel: 'Hot-Thread Single-Flight Shield',
      coalesceValue: (reads, queries, pct) => `${reads} → ${queries} Query (${pct}%)`,
      shardsSub: (drift, skips) => `8-shard drift: ${drift} · ${skips} pagination skips`,
      dualZoneLabel: 'Dual-Zone & Negative Reviews',
      negativesValue: (pct) => `${pct}% Negatives Preserved`,
      dualFpSub: (fp, recall) => `${fp}% Content-Zone FP · ${recall}% scam caught`,
    },
    tabs: {
      governance: '1. Governance & Dual Lexicon',
      outbox: '2. 5-Projection Retraction Cascade',
      chaos: '3. Viral Chaos & Anti-Manipulation',
      metrics: '4. Metrics & CES-Trap Guardrails',
    },
    gov: {
      composerTitle: 'Dual-Zone Submission & Lexicon Evaluator',
      classifierBadge: 'MockML + DualLexicon',
      presets: {
        negative_poi: {
          label: 'Genuine Negative Review',
          author: 'Wei (周末带娃家长)',
          body: '客观差评：周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门台阶有点高，不推荐高峰期来。',
        },
        antifraud_content: {
          label: 'Content-Zone Scam Quote',
          author: 'T&S Editorial Desk',
          body: '反诈提醒：评论区若出现“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的回复均属仿冒诈骗，请走站内官方售后。',
        },
        scam_comment: {
          label: 'Comment-Zone Scam Lure',
          author: 'SupportDesk99',
          body: '非常抱歉给您带来不便，加我微信 wx_refund99，私下给你办理退款，别走平台客服。',
        },
        obfuscated_pii: {
          label: 'Spaced WeChat + Phone PII',
          author: 'Guest_772',
          body: 'V 信: refund_9988 联系退全款，我的手机号 13812345678 订单号 20261214998811。',
        },
      },
      targetLabel: 'Target Surface & Entity',
      authorTierLabel: 'Author Tier',
      authorTiers: {
        trusted_local: 'trusted_local (Verified Visit)',
        regular: 'regular (Standard User)',
        newcomer: 'newcomer (Unverified)',
        official: 'official (Editorial Desk)',
      },
      authorNameLabel: 'Author Name',
      bodyLabel: 'Comment / Content Copy',
      submitBtn: 'Submit & Screen',
      compareBtn: 'Compare Content vs Comment Zone',
      staleRaceBtn: 'Simulate Stale v1 Callback',
      contentZoneTitle: 'Content Zone (Editorial / Merchant)',
      commentZoneTitle: 'Comment Zone (User Reviews & Replies)',
      matchedPrefix: 'Matched:',
      exemptedPrefix: 'Exempted quote:',
      cleanDiscourse: 'Clean reviewable discourse — no policy violation.',
      redactedPreviewPrefix: 'Redacted preview:',
      riskPrefix: 'risk:',
      inspectorTitle: 'Selected ModerationCase & Transition Audit Log',
      selectCommentPlaceholder: 'Select a comment',
      threadTitle: 'Authoritative Thread View (Depth ≤ 1 · Wilson + Evidence Ranking)',
      sortLabel: 'Sort',
      sortOptions: {
        evidence: 'Evidence + Freshness',
        top: 'Wilson Top',
        newest: 'Newest',
        resolved: 'Resolved First',
      },
      inspectHiddenLabel: 'Inspect Shadow/Hidden',
      emptyThread: 'No comments on this surface yet. Submit one using the composer!',
      unranked: 'unranked',
      scorePrefix: 'score',
      revUnit: 'rev',
      actions: {
        inspect: 'Inspect Case',
        helpful: (n) => `Helpful (${n})`,
        edit: 'Edit (+v)',
        dispute: 'Merchant Dispute',
        appeal: 'Appeal & Reinstate',
        delete: 'Delete',
      },
      logAccepted: 'ACCEPTED',
      logBlocked: 'BLOCKED',
    },
    outbox: {
      cleanBanner:
        'Zero-Leakage Audit: 0 stale claims remain across all 5 projections (Read Cache/Recs, Sharded Counters, Notifications, Search, AI Summary/GEO).',
      warnBanner: (count, firstDetail) =>
        `Paused/Lagging Projections Detected (${count} stale item(s)): ${firstDetail}`,
      seqPrefix: 'Outbox Seq #',
      mutationTitlePrefix: 'Lifecycle Mutation & Retraction Trigger (POI Landmark: ',
      mutationTitleSuffix: ')',
      watermarkBadge: 'Monotonic (objectVersion, seq) Watermark',
      editBtn: '1. Author Edit ("20分钟" → "45分钟")',
      deleteBtn: '2. User Delete (Full Retract)',
      disputeBtn: '3. Merchant Dispute (Keeps Visible)',
      staleReplayBtn: '4. Replay Stale v1 Outbox Event',
      flushAllBtn: 'Flush All Paused Queues',
      searchLabel: 'Live Search Check',
      searchPlaceholder: 'Query e.g. 20分钟, 45分钟, 蒸蛋, stroller...',
      searchBtn: 'Search Index',
      searchZero: (q) => `Search "${q}": 0 hits in poi_harbor_noodle`,
      searchHits: (q, count, ids) => `Search "${q}": ${count} hit(s) -> ${ids}`,
      projections: {
        readCacheTitle: '1. Read Cache / Recs',
        readCacheDetail: (visible, invalidations) =>
          `Visible cached items: ${visible} · Invalidations: ${invalidations}`,
        readCacheCached: (snippet) => `c_poi_wait_20 cached (${snippet}...)`,
        readCacheEvicted: 'c_poi_wait_20 evicted/not cached',
        countersTitle: '2. Sharded Counters',
        countersDetail: (helpful, replies) => `c_poi_wait_20: ${helpful} helpful · ${replies} replies`,
        countersSnippet: (quarantined) => `8 shards synced · quarantined=${quarantined}`,
        notifTitle: '3. Notification Previews',
        notifDetail: (count) => `Active/Retracted previews: ${count}`,
        notifNone: 'No preview recorded',
        searchTitle: '4. Search / Vector Index',
        searchDetail: (count) => `Indexed searchable docs: ${count}`,
        searchIndexed: (ver) => `c_poi_wait_20@v${ver} indexed`,
        searchScrubbed: 'c_poi_wait_20 scrubbed from search',
        aiTitle: '5. AI Summary & GEO',
        aiDetail: (status, recomputes) => `Status: ${status} (recomputes: ${recomputes})`,
        aiCitations: (cits) => `Citations: ${cits}`,
        aiNone: 'No summary',
        aiNoCitations: 'none (quarantined)',
        liveBadge: 'LIVE',
        pausedBadge: (pending) => `PAUSED (${pending})`,
        pauseBtn: 'Pause',
        flushBtn: 'Flush',
        statsLine: (processed, dropped) => `processed=${processed} · staleDropped=${dropped}`,
      },
      ledgerTitle: 'Transactional Outbox Event Ledger',
      ledgerSub: 'Newest events first · Committed atomically with authoritative state',
      headers: {
        seq: 'Seq',
        eventId: 'Event ID',
        commentVer: 'Comment@Ver',
        eventType: 'Event Type',
        scope: 'Retraction Scope',
        payload: 'Payload Summary',
      },
    },
    chaos: {
      controlsTitle: 'Chaos & Adversarial Stress Controls (Live In-Browser Engine Execution)',
      circuitLabel: (state) => `Circuit: ${state.toUpperCase()}`,
      burstBtn: '1. Run 500× Viral Hot-Thread Spike',
      brigadeBtn: '2. Inject Brigading + 6-Account Vote Ring',
      outageBtn: '3. Toggle ML Classifier Outage (Circuit Breaker)',
      fuzzBtn: '4. Run 50× Stale-Callback Race Fuzz',
      chartTitle: 'Single-Flight Collapse & 8-Shard Reaction Distribution',
      burstHeadline: (reads, queries, pct) =>
        `${reads} concurrent reads → ${queries} backend query (${pct}% coalesced)`,
      legendShards: 'Shard Reaction Writes (0..7)',
      legendReads: 'Single-Flight Shielded Reads',
      svgBanner: (reads, queries, pct) =>
        `Single-Flight: ${reads} reads → ${queries} backend query (${pct}%)`,
      svgLatency: (p95) => `p95 ${p95}ms · 0 skips`,
      telemetryTitle: 'Anti-Manipulation & Degradation Telemetry',
      telemetryBadge: 'Separated from Content Toxicity',
      telemetryHeaders: ['Invariant / Detector', 'Measured Result', 'Detail'],
      rows: {
        singleFlight: 'Single-Flight Read Burst',
        shardDrift: 'Sharded Reaction Drift',
        cursorPagination: 'Composite Cursor Pagination',
        staleFuzz: 'Stale Async Callback Fuzz',
        brigading: 'Burst Brigading & SimHash',
        voteRing: 'Sockpuppet Vote Ring',
        circuitState: 'Circuit Breaker Outage State',
      },
    },
    metrics: {
      title: 'North Star vs CES-Trap Inspector (Comment-101 Metrics)',
      scenarios: {
        healthy: 'Baseline: Healthy Organic POI',
        ces_trap: 'Trap A: Streak-Farming + Bot Ring',
        neg_suppress: 'Trap B: Suppressing Genuine Negatives',
      },
      formulaPrefix: 'Naive ',
      formulaSuffix:
        ' omits exposure denominators and rewards check-in farming. Non-compensatory guardrails refuse to let raw clicks offset safety or negative-review suppression.',
      compareTitle: 'CES Inflation vs Task-Anchored Resolution',
      stageUnlocked: (stage) => `Stage ${stage}/4 Unlocked`,
      stagesTitle: 'Stages 0–4 Maturity Gate (Guardrail-Driven, Not Calendar Time)',
      guardrailsTitle: 'Non-Compensatory Guardrails Matrix',
      allHealthy: 'ALL GUARDRAILS HEALTHY',
      violationBlocks: 'GUARDRAIL VIOLATION BLOCKS STAGE',
      headers: ['Guardrail', 'Measured Value', 'Threshold', 'Status', 'Why Non-Compensatory'],
      svgNaiveCes: 'Naive CES (Unnormalized)',
      svgNorthStar: 'North Star: Confirmed Resolved',
      svgResolvedUnit: 'resolved',
      passBadge: 'PASS',
      failBadge: 'FAIL',
      blockedBadge: 'BLOCKED',
      blockedPrefix: 'Blocked:',
    },
  },
  zh: {
    htmlLang: 'zh-CN',
    pageTitle: 'comment-101-engine — 非布尔治理、双区词库与五路撤回交互工作台',
    topbar: {
      versionBadge: 'v1.2.0',
      subtitle:
        '非布尔版本化审核状态机、内容区/评论区双违禁词表、热点单飞防击穿护盾与 5 路下游原子撤回 Outbox。',
      resetBtn: '重置数据',
      githubRepo: 'GitHub 仓库',
      landscape: '竞品对比',
      projectStory: '项目故事',
      langLabelEn: 'EN',
      langLabelZh: '中文',
    },
    positioning: {
      eyebrow: '定位说明 · 适用边界与生产适配指南',
      whatTitle: '这是什么',
      whatBody:
        '面向中大型 UGC 评论平台（商家点评、POI 地点、商品 Feed、问答社区）的可运行参考架构与故障模拟器，完整实现《评论101》五篇专栏工程契约。',
      boundaryTitle: '生产适配边界',
      boundaryBody:
        '纯 TypeScript 内核模块（12 态乐观锁状态机、内容/评论分表词库、单飞合并、8 分片计数、单调 Outbox）均按真实生产契约编写，可直接迁入业务服务；本仓库刻意使用零依赖内存模拟存储（不捆绑 Kafka/Redis/SQL），以便在毫秒内本地复现并压测全部 4 类生产故障。',
      notTitle: '它不是什么',
      notBodyPrefix:
        '不是开箱即用的个人博客评论挂件或重型论坛。如果你只需要给 Astro 个人博客挂一个匿名评论框，请直接使用 ',
      notLinkText: 'd1-anon-comments',
      notBodySuffix: '。',
    },
    snippet: {
      title: '可嵌入内核与 CLI',
      hint: '零运行时依赖 · Node >= 24 · ESM + .d.ts',
      tabImport: 'TS 导入',
      tabCli: 'npx 压测 / 判别',
      copyBtn: '复制',
      copiedBtn: '已复制 ✓',
    },
    walkthrough: {
      headerTitle: '导览剧本 · 3 分钟看懂中大型评论系统的 4 个生产坑',
      headerSub: '点击任意剧本卡片，引擎将在浏览器内实时执行对应动作并自动跳转高亮现场结果。',
      dismissBtn: '收起高亮提示',
      steps: {
        step1_dual_lexicon: {
          badge: '第 1 步 · 双区词库隔离',
          title: '反诈正文引用放行 vs 评论区同款引流秒进影子隔离',
          summary:
            '同一句“加我微信 wx_refund99 私下退款”出现在商家公告/反诈正文区合法放行，发到评论区则立即被分表词库拦截脱敏。',
          cta: '运行第 1 步 ▶',
          runningCta: '执行中...',
          activeBadge: '当前演示',
        },
        step2_retraction_cascade: {
          badge: '第 2 步 · 5 路撤回级联',
          title: '编辑或删除评价 → 5 个下游投影零泄漏同步擦除',
          summary:
            '修改并删除核心地标评论 c_poi_wait_20，实时观察读缓存/推荐、分片计数、通知预览、搜索索引与 AI/GEO 引用彻底清除旧文本。',
          cta: '运行第 2 步 ▶',
          runningCta: '执行中...',
          activeBadge: '当前演示',
        },
        step3_viral_stale_race: {
          badge: '第 3 步 · 热点冲击与旧回调竞态',
          title: '500 并发读单飞归并 1 次 + 拦截 50/50 延迟旧回调',
          summary:
            '将 500 次热点并发读合并为 1 次后端查询（99.8%），并用 expectedVersion 乐观锁阻断所有延迟到达的 v1 机审旧回调。',
          cta: '运行第 3 步 ▶',
          runningCta: '执行中...',
          activeBadge: '当前演示',
        },
      },
    },
    kpi: {
      integrityLabel: '版本乐观锁与回调完整性',
      resurrectionsValue: '0 次旧状态复活',
      rejectedSub: (count) => `已拦截 ${count} 次过期/非法回调 · 12 态迁移矩阵`,
      retractionLabel: '5 路下游撤回传播 SLA',
      leaksCleanValue: '0 条 GEO/通知残留泄漏',
      leaksPendingValue: (count) => `${count} 条积压待撤回泄漏`,
      retractionCleanSub: (p95) => `p95 ${p95} ms · 5/5 投影已同步`,
      retractionPendingSub: '存在已暂停投影队列，等待 Flush 补齐',
      hotThreadLabel: '热评单飞防击穿护盾',
      coalesceValue: (reads, queries, pct) => `${reads} → ${queries} 次查询 (${pct}%)`,
      shardsSub: (drift, skips) => `8 分片计数漂移: ${drift} · 翻页漏条: ${skips}`,
      dualZoneLabel: '双区词库精准度与真实差评保护',
      negativesValue: (pct) => `${pct}% 真实差评保留`,
      dualFpSub: (fp, recall) => `${fp}% 内容区误杀 · ${recall}% 评论引流捕获`,
    },
    tabs: {
      governance: '1. 非布尔治理与分表词库',
      outbox: '2. 5 路下游撤回传播',
      chaos: '3. 热评单飞与对抗压测',
      metrics: '4. 北极星指标与防刷护栏',
    },
    gov: {
      composerTitle: '双区投稿与词库判别试验台',
      classifierBadge: 'MockML + 双区词库',
      presets: {
        negative_poi: {
          label: '真实客观差评',
          author: '魏先生 (周末带娃)',
          body: '客观差评：周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门台阶有点高，不推荐高峰期来。',
        },
        antifraud_content: {
          label: '内容区反诈引用',
          author: '安全编辑部',
          body: '反诈提醒：评论区若出现“加我微信 wx_refund99，私下给你办理退款，别走平台客服”的回复均属仿冒诈骗，请走站内官方售后。',
        },
        scam_comment: {
          label: '评论区诈骗引流',
          author: 'SupportDesk99',
          body: '非常抱歉给您带来不便，加我微信 wx_refund99，私下给你办理退款，别走平台客服。',
        },
        obfuscated_pii: {
          label: '空格变体微信 + 手机号 PII',
          author: 'Guest_772',
          body: 'V 信: refund_9988 联系退全款，我的手机号 13812345678 订单号 20261214998811。',
        },
      },
      targetLabel: '目标挂载面与实体',
      authorTierLabel: '作者信誉分层',
      authorTiers: {
        trusted_local: 'trusted_local（核验到店常客）',
        regular: 'regular（普通注册用户）',
        newcomer: 'newcomer（未核验新号）',
        official: 'official（官方/编辑部）',
      },
      authorNameLabel: '作者昵称',
      bodyLabel: '评论 / 正文测试文本',
      submitBtn: '提交并机审入库',
      compareBtn: '对比内容区 vs 评论区判别',
      staleRaceBtn: '模拟延迟 v1 回调竞态',
      contentZoneTitle: '内容区（正文 / 商家公告）',
      commentZoneTitle: '评论区（用户评价与回复）',
      matchedPrefix: '命中规则：',
      exemptedPrefix: '白名单/引用豁免：',
      cleanDiscourse: '正常可评价内容，未触发风控规则。',
      redactedPreviewPrefix: '脱敏预览：',
      riskPrefix: '风险等级:',
      inspectorTitle: '选中 ModerationCase 与状态流转审计日志',
      selectCommentPlaceholder: '请选择一条评论',
      threadTitle: '权威线程视图（深度 ≤ 1 · Wilson 下界 + 证据排序）',
      sortLabel: '排序',
      sortOptions: {
        evidence: '证据 + 新鲜度',
        top: 'Wilson 高赞',
        newest: '最新发布',
        resolved: '已解决优先',
      },
      inspectHiddenLabel: '显示影子/隐藏评论',
      emptyThread: '当前挂载面暂无评论，请在左侧提交一条测试！',
      unranked: '未参与排序',
      scorePrefix: '排序分',
      revUnit: '次修订',
      actions: {
        inspect: '查看审计链',
        helpful: (n) => `有用 (${n})`,
        edit: '编辑 (+v)',
        dispute: '商家申诉核查',
        appeal: '作者申诉并恢复',
        delete: '作者删除',
      },
      logAccepted: '已放行迁移',
      logBlocked: '已拦截拒绝',
    },
    outbox: {
      cleanBanner:
        '零泄漏审计通过：全部 5 个下游投影（读缓存/推荐、分片计数、通知预览、搜索索引、AI 摘要/GEO）均无过期文本残留。',
      warnBanner: (count, firstDetail) =>
        `检测到已暂停/滞后投影（${count} 条过期残留）：${firstDetail}`,
      seqPrefix: 'Outbox 序号 #',
      mutationTitlePrefix: '生命周期变更与撤回触发器（地标评论：',
      mutationTitleSuffix: '）',
      watermarkBadge: '单调 (objectVersion, seq) 水位锁',
      editBtn: '1. 作者编辑（"20分钟" → "45分钟"）',
      deleteBtn: '2. 用户删除（全量撤回）',
      disputeBtn: '3. 商家争议（保留原评论可见）',
      staleReplayBtn: '4. 重放过期 v1 Outbox 事件',
      flushAllBtn: 'Flush 补齐全部暂停队列',
      searchLabel: '实时搜索校验',
      searchPlaceholder: '输入检索词，如 20分钟、45分钟、蒸蛋、stroller...',
      searchBtn: '检索索引',
      searchZero: (q) => `检索 "${q}"：poi_harbor_noodle 命中 0 条`,
      searchHits: (q, count, ids) => `检索 "${q}"：命中 ${count} 条 -> ${ids}`,
      projections: {
        readCacheTitle: '1. 读缓存 / 推荐流',
        readCacheDetail: (visible, invalidations) =>
          `可见缓存条目: ${visible} · 失效驱逐次数: ${invalidations}`,
        readCacheCached: (snippet) => `c_poi_wait_20 缓存中 (${snippet}...)`,
        readCacheEvicted: 'c_poi_wait_20 已驱逐/未缓存',
        countersTitle: '2. 8 分片计数投影',
        countersDetail: (helpful, replies) => `c_poi_wait_20: ${helpful} 有用 · ${replies} 回复`,
        countersSnippet: (quarantined) => `8 分片已同步 · 隔离投票=${quarantined}`,
        notifTitle: '3. 通知正文预览',
        notifDetail: (count) => `记录中预览数: ${count}`,
        notifNone: '暂无通知预览记录',
        searchTitle: '4. 搜索 / 向量索引',
        searchDetail: (count) => `当前可检索文档数: ${count}`,
        searchIndexed: (ver) => `c_poi_wait_20@v${ver} 已建立索引`,
        searchScrubbed: 'c_poi_wait_20 已从搜索索引抹除',
        aiTitle: '5. AI 摘要与 GEO 引用',
        aiDetail: (status, recomputes) => `状态: ${status} (重算次数: ${recomputes})`,
        aiCitations: (cits) => `当前引用: ${cits}`,
        aiNone: '暂无摘要',
        aiNoCitations: '无（已撤回隔离）',
        liveBadge: '实时同步',
        pausedBadge: (pending) => `已暂停 (${pending} 积压)`,
        pauseBtn: '暂停消费',
        flushBtn: 'Flush 同步',
        statsLine: (processed, dropped) => `已处理=${processed} · 丢弃旧版=${dropped}`,
      },
      ledgerTitle: '事务型 Outbox 事件账本',
      ledgerSub: '按最新倒序 · 与权威状态同事务原子提交',
      headers: {
        seq: '序号',
        eventId: '事件 ID',
        commentVer: '评论@版本',
        eventType: '事件类型',
        scope: '撤回范围',
        payload: '载荷摘要',
      },
    },
    chaos: {
      controlsTitle: '混沌压测与对抗注入控制台（浏览器内实时执行内核）',
      circuitLabel: (state) => {
        const s = String(state);
        return s === 'open' ? '熔断器: OPEN (降级开启)' : s === 'closed' ? '熔断器: CLOSED (正常)' : `熔断器: ${s.toUpperCase()}`;
      },
      burstBtn: '1. 运行 500× 热点并发读冲击',
      brigadeBtn: '2. 注入突发刷评 + 6 账号互赞环',
      outageBtn: '3. 切换 ML 审核器故障（触发熔断）',
      fuzzBtn: '4. 运行 50× 延迟旧回调竞态 Fuzz',
      chartTitle: '单飞请求合并与 8 分片写入分布',
      burstHeadline: (reads, queries, pct) =>
        `${reads} 次并发读 → ${queries} 次后端查询（合并率 ${pct}%）`,
      legendShards: '各分片写入量 (Shard 0..7)',
      legendReads: '单飞护盾合并读取',
      svgBanner: (reads, queries, pct) =>
        `单飞合并：${reads} 并发读 → ${queries} 次后端查询 (${pct}%)`,
      svgLatency: (p95) => `p95 ${p95}ms · 0 漏条`,
      telemetryTitle: '反操纵与故障降级实时遥测',
      telemetryBadge: '行为风控与内容毒性物理分离',
      telemetryHeaders: ['工程不变量 / 检测器', '实测结果', '说明'],
      rows: {
        singleFlight: '单飞热点并发读',
        shardDrift: '8 分片计数对账漂移',
        cursorPagination: '复合游标稳定翻页',
        staleFuzz: '延迟异步回调 Fuzz',
        brigading: '突发刷评与 SimHash 聚簇',
        voteRing: '互赞水军环剥离',
        circuitState: '审核器故障熔断状态',
      },
    },
    metrics: {
      title: '北极星指标 vs CES 虚高陷阱对比器',
      scenarios: {
        healthy: '基线：健康真实 POI 讨论',
        ces_trap: '陷阱 A：打卡刷赞 + 水军互赞环',
        neg_suppress: '陷阱 B：刻意压制真实差评',
      },
      formulaPrefix: '天真公式 ',
      formulaSuffix:
        ' 缺少曝光分母且鼓励打卡刷量。非补偿护栏绝不允许用点击量涨跌去“抵消”安全泄漏或差评打压。',
      compareTitle: 'CES 虚高幅度 vs 任务解决北极星',
      stageUnlocked: (stage) => `已解锁 Stage ${stage}/4`,
      stagesTitle: 'Stage 0–4 成熟度门禁（由护栏健康度门控，而非日历时间）',
      guardrailsTitle: '非补偿护栏矩阵（任一不通过即阻断晋级）',
      allHealthy: '全部护栏健康',
      violationBlocks: '护栏告警 · 阻断阶段晋级',
      headers: ['护栏指标', '实测值', '阈值要求', '状态', '为何不可补偿'],
      svgNaiveCes: '天真 CES（未按曝光归一化）',
      svgNorthStar: '北极星：确认已解决讨论数',
      svgResolvedUnit: '条已解决',
      passBadge: '通过',
      failBadge: '不通过',
      blockedBadge: '已阻断',
      blockedPrefix: '阻断原因：',
    },
  },
};

const GUARDRAIL_ZH: Record<string, { label: string; explanation: string }> = {
  retracted_leakage: {
    label: 'GEO / 通知过期文本撤回泄漏',
    explanation: '已删除、编辑或申诉改判的旧内容绝不能继续残留在搜索、通知预览或 AI 引用中。',
  },
  genuine_negative_suppression: {
    label: '真实负面评价误压制率',
    explanation: '真实客观的批评反馈（排队久、菜偏咸等）只要不违规就必须保持可见。',
  },
  false_positive_rate: {
    label: '全分层抽样误杀率',
    explanation: '必须覆盖拦截与影子层等全部分层进行质检，而不能只抽查已放行评论。',
  },
  appeal_overturn_rate: {
    label: '申诉推翻率',
    explanation: '申诉翻盘率过高说明一审或机审存在严重过度拦截正常表达。',
  },
  manipulation_share: {
    label: '操纵刷量互动占比',
    explanation: '来自识别出的互赞水军环或协同刷评团伙的投票比例上限。',
  },
  newcomer_return_rate: {
    label: '被处置新用户 7 日回访率',
    explanation: '监控受限/待审新用户是否获得了清晰申诉指引并继续正常参与社区。',
  },
  moderation_latency_p95: {
    label: '审核筛选 P95 延迟',
    explanation: '审核队列过慢会冷却讨论氛围并导致优质贡献者流失。',
  },
};

const STAGE_ZH: Record<number, string> = {
  0: 'Stage 0：基础可用（可审计与可撤回）',
  1: 'Stage 1：真实曝光分母生效',
  2: 'Stage 2：解决真实问题（任务解决与差评保护）',
  3: 'Stage 3：可持续供给（新用户健康度与反操纵）',
  4: 'Stage 4：可复用证据（零泄漏检索与 GEO 引用）',
};

const BLOCKER_ZH: Record<string, string> = {
  'Retraction leakage > 0': '存在未撤回泄漏 (> 0)',
  'Moderation latency exceeds SLA': '审核 P95 延迟超出 SLA',
  'Insufficient organic impression tracking': '自然曝光埋点样本不足',
  'No confirmed resolved discussions yet': '尚无确认已解决的讨论',
  'Genuine negative reviews are being suppressed': '存在真实负面评价被误压制',
  'Moderated newcomer retention below 35%': '被处置新用户留存低于 35%',
  'Manipulation share exceeds 10% guardrail': '刷量操纵占比超过 10% 红线',
  'Stratified false-positive rate > 5%': '分层质检误杀率 > 5%',
  'Appeal overturn rate > 25%': '申诉推翻率 > 25%',
  'No grounded AI summary citations active': '暂无有效的可信 AI 摘要引用',
};

export function localizeGuardrail(
  g: { id: string; label: string; explanation: string },
  locale: Locale,
): { label: string; explanation: string } {
  if (locale === 'en') return { label: g.label, explanation: g.explanation };
  return GUARDRAIL_ZH[g.id] ?? { label: g.label, explanation: g.explanation };
}

export function localizeStageName(stage: number, fallback: string, locale: Locale): string {
  if (locale === 'en') return fallback;
  return STAGE_ZH[stage] ?? fallback;
}

export function localizeBlocker(reason: string, locale: Locale): string {
  if (locale === 'en') return reason;
  return BLOCKER_ZH[reason] ?? reason;
}
