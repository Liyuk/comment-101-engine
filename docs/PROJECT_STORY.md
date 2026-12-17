---
title: "comment-101-engine：把评论系统的非布尔治理、双区词表与五端撤回写进可验证引擎"
seoTitle: "评论治理与五端撤回引擎：comment-101-engine"
description: "零运行时依赖的 Node 24 + TypeScript 评论治理与撤回引擎，覆盖乐观并发非布尔状态机、内容区与评论区双词表、热点单飞防击穿和五投影零泄漏撤回。"
createdAt: 2026-12-14
locale: zh-CN
translationStatus: original
status: active
repositoryUrl: https://github.com/Liyuk/comment-101-engine
draft: true
tags: [open-source, typescript, systems-design, governance, metrics, reproducibility]
primaryQuery: "评论系统治理与撤回传播引擎"
searchIntent: project
relatedQueries:
  - "非布尔评论审核状态机"
  - "内容区与评论区双违禁词表"
  - "评论删除后搜索与AI摘要撤回"
  - "开源评论系统与风控引擎对比"
translationKey: 2026/12/comment-101-engine
---

写完[《评论101》五篇专栏](https://liyuk.com/writing/2026/10/comment-101/)之后，我一直觉得还缺样东西。文字里反复讲“审核不能只有一个布尔值”“内容区和评论区不能共用一张违禁词表”“评论删了以后搜索、通知预览和 AI 摘要必须一起撤回”，但读者如果真想动手试一遍“延迟到达的旧审核回调到底怎么把已删除评论重新放出来”，或者看看“商家投诉差评为什么不该直接隐藏正文”，光看架构图其实很难建立手感。

等我回头在 2026 年 12 月的开源和商业方案里找现成参考实现时，发现两边正好各缺一块。自建评论组件（`Remark42`、`Artalk`、`Isso`、`Coral`）把精力放在前端挂件和基础 CRUD 上：审核状态往往压缩成 `IsPending`、`PendingApproval` 布尔字段或者单张关键词黑名单，其中 `Coral` 的内置毒性识别还绑在将于 **2026 年 12 月 31 日正式下线**的 Jigsaw Perspective API 上；反过来，开源 Trust & Safety 引擎 `ROOST Osprey` 和 `Coop` 虽然把规则和人工队列做得很重，却自带 Kafka、Druid、ClickHouse、Scylla 等六七套基础设施依赖，且完全不管评论线程深度、`place_id` 锚点、热点分片计数和下游搜索撤回。两边合在一起，中间刚好空出一块：缺一套不绑死重型中间件、能跑通“评论数据面 + 治理控制面 + 下游撤回面”的可验证参考引擎。

于是我把那五篇专栏里拆过的边界约束写成了 [`comment-101-engine`](https://github.com/Liyuk/comment-101-engine)：零第三方运行时依赖的 Node 24 + TypeScript 内核，配一套确定性对抗压测脚本，以及支持 `中文 / EN` 双语切换与 **4 大生产评论故障实验室（`💥 看朴素写法怎么炸` vs `🛡️ 跑通完整架构怎么修`）** 的[在线交互工作台](https://liyuk.github.io/comment-101-engine/)。

> **5 秒速览 · 痛点 / 价值 / 选型区分**
> - **痛点在哪**：布尔值 `is_deleted` + 单张关键词黑名单 + `SELECT COUNT(*)` 在第一天完全够用 —— 直到真实流量与黑灰产打进来。
> - **价值与可学内容**：面向中大型 UGC 评论平台（商家点评、POI 地点、商品 Feed、问答社区）的 **4 类生产事故交互仿真沙盒与纯 TS 参考内核**（12 态乐观锁状态机、内容区 vs 评论区双词表、单飞合并、8 分片计数、单调版本 Outbox）；本仓库刻意运行在内存模拟存储上，以便在毫秒内本地复现并对比“朴素写法怎么炸”与“完整架构怎么修”。
> - **选型区分**：如果你只需要 10 分钟给 Astro 个人博客挂一个极简匿名评论框，请直接使用 **[d1-anon-comments](https://github.com/Liyuk/d1-anon-comments)**；如果你想学习或落地高并发审核、五端级联撤回与热点抗击穿架构，请看 `comment-101-engine`。

## 四层边界怎么在代码里互相卡住

很多人搭评论系统习惯先建一张大宽表：`comments(id, target_id, body, approved, likes, reply_count)`。早期上线只要半天，但只要遇到“用户刚把排队 20 分钟改成 45 分钟，十秒前发出去的旧版本机审回调才回来”“反诈科普文章里引用了一句评论区诈骗话术被整篇拦截”“一条虚假评价删掉三天后依然挂在地点 AI 摘要里”，宽表和布尔状态就会立刻缠成一团。

```mermaid
flowchart LR
    Write["Write Plane: CommentObject / Relation / UserReaction"] -->|"expectedVersion + idempotencyKey"| Gov["Governance Plane: Non-Boolean 12-State Machine"]
    Lex["Dual-Zone Lexicon + Perspective-Free Classifier"] --> Gov
    Anti["Anti-Manipulation: Brigading / SimHash / Vote-Ring"] --> Runtime["Hot-Thread Runtime: Single-Flight + 8 Shards + Circuit Breaker"]
    Gov -->|"Atomic Commit"| Outbox["Transactional Outbox (objectVersion, seq)"]
    Outbox --> P1["1. Read Cache"]
    Outbox --> P2["2. Sharded Counters"]
    Outbox --> P3["3. Notification Previews"]
    Outbox --> P4["4. Search & Vector Index"]
    Outbox --> P5["5. AI Summary & GEO Citations"]
```

在这个结构里，有四处设计刻意和常见教程反着走：

**1. 领域存储分表与版本化非布尔状态机（`src/domain/`、`src/governance/state-machine.ts`）。** `CommentObject` 只管不可变修订历史和拆开表达的来源维度（`authorshipMode`、`experienceEvidence`、`trainingEligibility` 等，拒绝单一 `is_ai` 布尔值）；回复关系拆进 `CommentRelation`，在服务端写死餐饮 POI 场景 `maxReplyDepth = 1`，当有人在二级评论下继续回复时，由服务端自动压平到根评论下并用 `replyToUserId` 保留真实对话对象；审核状态独立成 `ModerationCase`，把 `lifecycle`（`submitted -> pre_screened -> pending_manual -> public | folded | author_only_shadow | hidden | deleted_by_user | removed_by_policy -> appealed -> reinstated | upheld`）、`visibility`、`riskTier` 和 `appealStatus` 拆成四个正交维度。所有状态迁移和编辑都检查 `expectedVersion`，一旦延迟到达的 `v1` 回调碰上已经编辑到 `v2` 或已被用户删除的评论，状态机直接拒绝迁移并将证据记入 `rejectedCallbacks`。商家发起争议时只切换 `visibility = merchant_disputed_visible` 挂起复核工单，原差评在核查期间依然保持公开可见。

**2. 内容区与评论区双词表隔离，并摆脱 Perspective API 依赖（`src/governance/risk.ts`）。** 引擎把 `content_zone` 和 `comment_zone` 拆成两套规则表，并配合带负责人与过期时间的局部白名单及空格/全半角混淆还原。以餐饮反诈场景为例：把“警惕骗局：加我微信 wx_refund99，私下给你办理退款，别走平台客服”提交到 `Content Zone`（反诈指南正文或商家公告），系统按引用/教育语境直接放行（`public`）；把完全相同的一句话提交到 `Comment Zone`（POI 评论或回复），则立即命中 `comment.off_platform_solicitation` 并进入 `author_only_shadow` 隔离，同时生成脱敏预览。而“周末带娃等了50分钟还没上菜，儿童餐太咸，推车进门台阶有点高”这类真实负面评价，即使情绪消极也会稳定留在 `public` 的 `reviewable_discourse` 分层里。分类器接口 `ModerationClassifier` 彻底避开了将在 2026 年底停服的 Perspective API，内置确定性 `RuleBasedClassifier`、`MockMLClassifier` 以及可接入 `omni-moderation-latest` 的 `BYOKModerationAdapter`。行为层反操纵（突发刷评、64 位 SimHash / 3-gram Jaccard 近重复聚簇、互赞刷榜环）则与内容毒性分开独立计算。

**3. 热点单飞防击穿、8 分片计数与分级熔断（`src/runtime/hot-thread.ts`）。** 热点详情页读请求按 `(targetType, targetId, sortMode, contentVersion, cursor, viewerScope)` 走单飞合并器，并发突刺时只放行 1 次底层组装，其余并发请求共享同一份 `Promise`；点赞/有用等写请求通过哈希分散到 8 个计数分片（`ShardedCounterStore`），并与 `UserReaction` 唯一键和 `idempotencyKey` 对账；排序融合 Wilson 置信下界、时间衰减与到店/推车/等位时长等结构化证据字段，再用 `(sortScore, commentId)` 复合游标翻页消除分数抖动时的重复与漏条。当模拟 ML 审核器故障或超时触发熔断器（`OPEN`）时，高风险未核验外链评论自动闭锁落入 `pending_manual`，而带到店核验的常规低风险评论则经规则底座放行并进入异步复检队列，避免全站评论直接不可用。

**4. 事务型 Outbox 驱动五投影零泄漏撤回（`src/pipeline/propagation.ts`）。** 每次权威写入或状态变更都会原子追加带单调 `(objectVersion, seq)` 水位的 `OutboxEvent`，同时驱动 **Read Cache**、**Sharded Counters**、**Notification Previews**、**Search / Vector Index** 和 **AI Summary & GEO Citations** 五个投影消费。任何落后重放的旧版本事件都会被水位拦截；当作者把“约20分钟”更新成“45分钟”或彻底删除评论时，不仅搜索索引会抹除旧声明、通知预览会立即脱敏为 `[Comment retracted — content unavailable]`，连已经生成的地点 AI 摘要都会把该 `commentId` 从引用列表剥离并触发摘要重算或隔离。

## 为什么不直接套用现有开源工具或单一 SaaS

以下对比事实均在 **2026-12-14** 核实自各项目公开仓库与官方定价文档：

| 方案 | 协议 / 牵引力（2026-12） | 核心定位 | 这次未直接采用的工程约束 |
| --- | --- | --- | --- |
| **Coral by Vox Media** | Apache-2.0（`2,010★` / TS） | 新闻评论与审核平台 | 内置毒性检测耦合将于 **2026-12-31 停服** 的 Perspective API；单租户单一词表，缺少 AI 摘要/搜索撤回 Outbox |
| **Remark42 / Artalk / Isso** | MIT（Go `5,663★` / `2,382★` / Python `5,313★`） | 轻量自部署博客评论引擎 | 审核状态基本退化为布尔或整数标记，计数直接挂在评论行上，无独立 `moderation_cases` 申诉链与五端撤回传播 |
| **Discourse** | GPL-2.0（`48,193★` / Ruby） | 完整社区论坛平台 | Rails + Postgres + Redis + Sidekiq 重型论坛单体，不适合作为跨 POI/SKU/文章的轻量数据与治理控制面 |
| **ROOST Osprey & Coop** | Apache-2.0（`518★` / `156★`） | 开源 Trust & Safety 规则与审核台 | 需要 Kafka/Druid/ClickHouse/Scylla 等六套以上重基础设施，且完全没有评论实体、游标翻页与 GEO 撤回原语 |
| **FastComments / Hyvor Talk** | 闭源商业 SaaS | 托管实时评论与 AI Agent 审核 | 闭源托管边界，缺乏双区词表隔离、准则文档版本历史，也无法强制主机侧搜索与 AI 引用撤回 |
| **Deploy (Hive) / Alice / Checkstep** | 商业 T&S API / 企业合规平台 | 多模态识别或 DSA/OSA 合规层 | 属于外部无状态分类或企业合规覆盖层，不托管评论关系存储、分片计数与下游检索撤回 |
| **`comment-101-engine`** | **MIT（Node 24 + 严格 TS）** | **评论数据与治理控制参考引擎** | 聚焦数据分离、双区安全、热点防击穿与五端撤回验证，不捆绑前端样式皮肤与多模态音视频流水线 |

如果工程上改用“单张 Postgres 评论表 + `approved` 布尔列 + 夜间定时全量重建索引”，上线第一周确实省事；但在《评论101》讨论的那几类故障面前，这种替代方案有两个跨不过去的硬约束：异步回调延迟到达时布尔字段无法区分“未审”“复审覆盖”与“用户已删”，而夜间批量重建索引意味着一条被投诉或删除的错误等待时间会在 AI 摘要和推送预览里继续裸奔数小时。

## 用 `Seed = 20261214` 跑一遍对抗场景

工作台和压测脚本共享同一个餐饮 POI 确定性数据集（`Seed = 20261214`），围绕“港湾面馆（`poi_harbor_noodle`）周末带娃等位”与“反诈指南正文区”展开。

![4 大生产评论故障实验室工作台](./docs/screenshots/hero.webp)
*4 大生产评论故障实验室（`?tab=governance`）：顶栏与 5 秒速览直接点明痛点、可学价值与 `d1-anon-comments` 选型边界；点击任一事故即可对照「朴素写法怎么炸」与「完整架构怎么修」。*

在 Node 24 下执行 `npm run bench`，五个对抗子套件给出的实测结果如下：

| 对抗验证场景 | 关键测试参数 | 实测输出指标 |
| --- | --- | --- |
| **热点单飞与 8 分片计数** | 500 并发病毒读 + 120 次互动写入（含 20 次幂等重试） | 500 并发归并为 **1 次查询（99.8% 合并）**，`p95 < 10ms`；计数漂移 **0**；复合游标翻页重复 **0**、漏条 **0** |
| **异步延迟回调竞态** | 25 条并发编辑/删除评论 × 50 次延迟 `v1` 回调 | **`50/50` 被 `expectedVersion` 拒绝**，旧状态复活 **0** |
| **双区词表与黑灰产检测** | 内容区反诈引用 vs 评论区引流 / 真实差评 / 6 账号刷榜环 | 内容区误杀 **0/3 (0.0%)**，评论区引流捕获 **100%**，真实差评保留 **100% (3/3)**，隔离 **6 个刷赞账号（18 次操纵投票）** |
| **五投影撤回 SLA 与零泄漏** | 30 次编辑/删除/隐藏操作（435 次投递）+ 50 次旧事件重放 | 传播 **`p95 < 0.05ms`**；旧版重放拦截 **50/50**；搜索、通知与 AI 引用泄漏 **0** |
| **熔断降级与 CES 陷阱** | ML 分类器断网熔断 + 打卡水军刷赞实验 | 熔断开启后高风险外链闭锁、低风险核验评论优雅降级；刷赞实验让天真 **CES 虚高 +281.5%**，非补偿护栏将其拦截在 **`Stage 1/4`** |

![五投影撤回传播事故实验室视图](./docs/screenshots/outage-cascade.webp)
*Outage 2 演练与 Tab 2（`?tab=outbox`）：把 `c_poi_wait_20` 从“20分钟”编辑为“45分钟”并触发用户删除后，朴素模式在 4/5 个下游读面泄漏，而 Outbox 模式让五端投影全部同步清除——搜索 `"20分钟"` 返回 `0 hits`，通知预览自动脱敏，AI 摘要立即剔除失效引用。*

![热点并发防击穿与抗刷赞排序实验室](./docs/screenshots/hot-thread.webp)
*Outage 3 演练与 Tab 3（`?tab=chaos`）：浏览器端直接执行 500 并发单飞防击穿（8 个分片均匀承接写入）、刷评与互赞环剥离以及 ML 分类器故障熔断。*

## 目前的状态与明确不做什么

当前仓库处于 `v1.3.0` 可运行状态（`active`）：严格 `tsc --noEmit` 与 `npm run build`（产出带 `.d.ts` 类型声明的 `dist/` ESM 包与 `bin/comment-101-engine.js` CLI）均已通过，`node --test` 共 **18/18** 项单元与集成测试全部通过，确定性 `npm run bench` 与 `npm pack --dry-run` 验证通过，采用深色工程顶栏（`#0F172A`）与蓝图工作区（`#F4F7FB`）的 GitHub Pages 中英双语工作台（含 **4 大生产评论故障实验室**、5 秒痛点/选型速览、可复制 TS/CLI 接入片段与 4 页签深度控制台）在无头 Chromium（`1440×900`）下交互与截图均已验证、零控制台报错。

这套实现刻意保持了三项工程约束带来的局限：第一，当前存储和单飞合并器运行在单进程内存中，虽然数据结构已按分片与事务边界写死，跨多实例部署时仍需将分片写入与 Outbox 接到 PostgreSQL + Redis；第二，默认 `MockMLClassifier` 是为离线可复现性准备的语义模拟器，生产部署需在 `BYOKModerationAdapter` 中接入实际模型密钥或自托管推理网关；第三，搜索投影采用轻量双语分词与向量倒排映射，规模化外部全文检索仍建议同步接入专用搜索引擎。

最后把边界划清楚，以下事情 `comment-101-engine` **不会做**：

- **不做即插即用的多皮肤前端评论插件**：重点是后端领域边界、状态机、风控和撤回契约，而不是替换 Giscus/Artalk 的站点挂载脚本。
- **不做重型论坛门户**：不提供板块权限树、用户等级徽章商店、私信聊天室或站内长文编辑器。
- **不代替人工 BPO 审核团队与监管法务申报**：不内置 7×24 小时人工外包坐席、欧盟 DSA/英国 OSA 法定报表提交接口或跨平台威胁情报订阅。
- **不处理音视频多模态解帧与 CSAM 媒体哈希比对**：图像 OCR、语音转写与媒体指纹匹配属于上游多媒体流水线，不在文本与实体关系引擎范围内。
