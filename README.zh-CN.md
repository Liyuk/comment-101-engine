# comment-101-engine

[English README](./README.md) · [在线故障实验室 (中文)](https://liyuk.github.io/comment-101-engine/?lang=zh) · [Outages Lab (EN)](https://liyuk.github.io/comment-101-engine/?lang=en) · [竞品对比矩阵](./docs/COMPETITIVE_LANDSCAPE.md) · [项目故事](./docs/PROJECT_STORY.md)

**面向《评论101》系列架构的零运行时依赖 Node 24 + TypeScript 参考引擎（`v1.3.0`）与「4 大生产评论故障实验室（💥 看朴素写法怎么炸 vs 🛡️ 跑通完整架构怎么修）」。**

> ### 5 秒速览 · 这个项目解决什么问题
> - **痛点在哪：** *“布尔值 `is_deleted` + 单张关键词黑名单 + `SELECT COUNT(*)` 在第一天完全够用 —— 直到真实流量与黑灰产打进来。”*
> - **价值与可学内容：** *“面向规模化评论系统的 4 类真实生产事故交互式沙盒与纯 TS 参考内核：一次看懂「朴素写法怎么炸」与「完整架构怎么修」。”*
> - **选型区分：** 只想 10 分钟给 Astro 个人博客挂一个极简匿名评论框？请用 **[d1-anon-comments](https://github.com/Liyuk/d1-anon-comments)**。学习或落地高并发审核、五端级联撤回与热点抗击穿架构？**看 `comment-101-engine`。**

现有轻量化开源评论组件（`Remark42`、`Artalk`、`Isso`、`Coral`）普遍将审核状态压缩为布尔标记或单一词表（其中 Coral 的毒性检测强绑定将于 **2026 年 12 月 31 日下线** 的 Jigsaw Perspective API）；而重型风控平台（`ROOST Osprey/Coop`）则需要 6 套以上基础设施组件且完全缺少评论线程、POI/SKU 锚点与游标分页原语——两者均未实现在评论编辑、删除或申诉改判后从搜索、通知预览与 AI 摘要 / GEO 引用中自动撤回旧信息的事件链路。

`comment-101-engine` 内置中英双语（`中文 / EN` 一键切换与 `?lang=zh|en`）的 **4 大生产评论故障实验室**，每个事故均可实时切换 **`💥 看朴素写法怎么炸`** 与 **`🛡️ 跑通完整架构怎么修`**，用三段白话拆解 **痛点现象 · 实时数据对比 · 可复用架构模式**：

1. **事故 1 · 非布尔状态机 + 语义分层风控** → [`src/governance/state-machine.ts`](./src/governance/state-machine.ts) & [`src/governance/risk.ts`](./src/governance/risk.ts)
2. **事故 2 · 撤回/删评漏传播：前台已删、热榜还在（`4/5` 泄漏 vs `0/5` 泄漏）** → [`src/pipeline/propagation.ts`](./src/pipeline/propagation.ts)
3. **事故 3 · 爆帖并发写锁死与评论计数漂移（`p99 1,840 ms / -37` vs `500 → 1` 查询 / `0` 漂移）** → [`src/runtime/hot-thread.ts`](./src/runtime/hot-thread.ts)
4. **事故 4 · 前排刷赞控评与恶意点踩埋没干货（`#9` 埋没 vs `#1` Wilson + 可信加权）** → [`src/metrics/evaluation.ts`](./src/metrics/evaluation.ts) & [`src/runtime/hot-thread.ts`](./src/runtime/hot-thread.ts)

![4 大生产评论故障实验室中文工作台截图](./docs/screenshots/hero-zh.webp)

---

## 核心能力

1. **对象 / 关系 / 审核 / 计数严格分离的领域模型（`src/domain/`）**
   - 严格拆分 `CommentObject`（不可变修订历史与非布尔 `ProvenanceMetadata`）、`CommentRelation`（支持 `place`/`content`/`product`/`question`/`thread` 锚定、服务端强制 `depth <= 1` 与独立 `replyToUserId`）、`ModerationCase`（`lifecycle × visibility × riskTier × appealStatus`）、`UserReaction`、`InteractionEvent` 与可重建分片 `CommentCounters`。
   - 写入层强制 `idempotencyKey` 幂等去重与 `expectedVersion` 乐观锁校验。
2. **带版本校验的非布尔审核状态机（`src/governance/state-machine.ts`）**
   - 覆盖 `submitted -> pre_screened -> pending_manual -> public | folded | author_only_shadow | hidden | deleted_by_user | removed_by_policy -> appealed -> reinstated | upheld` 完整迁移矩阵。
   - 对延迟到达的异步机审/人审回调校验 `expectedVersion`，拒绝旧版本“复活”已编辑或已删除评论，并将拦截记录写入 `rejectedCallbacks`。
   - 商家投诉仅生成带证据的 `merchant_disputed_visible` 复核工单，绝不直接隐藏真实差评；内置覆盖全部结果分层的 AI 质检抽样统计。
3. **内容区 vs 评论区双词表、去 Perspective 适配器与反操纵检测（`src/governance/risk.ts`）**
   - 物理隔离 `content_zone` 与 `comment_zone` 规则表，支持带负责人和过期时间的局部白名单及空格/全半角混淆还原：正文反诈文章引用“加我微信私下退款”可合法通过（`0%` 误杀），而评论区同款引流立即进入隔离并脱敏；同时保护真实负面餐饮评价不被误判。
   - 抽象无 Perspective 依赖的 `ModerationClassifier` 接口（内置 `RuleBasedClassifier`、`MockMLClassifier`、`BYOKModerationAdapter`）。
   - 独立行为风控引擎检测突发刷评（Burst Brigading）、64 位 SimHash + 3-gram Jaccard 近重复水军簇与互赞刷榜环（Sockpuppet Vote Ring）。
4. **热点单飞防击穿、8 分片计数与分级降级熔断器（`src/runtime/hot-thread.ts`）**
   - 针对 `(targetType, targetId, sortMode, contentVersion, cursor, viewerScope)` 做并发单飞请求合并（500 并发读归并为 1 次查询）；8 分片点赞计数支持无漂移重建；采用 Wilson 下界 + 时间衰减 + 证据加权排序及 `(sortScore, commentId)` 稳定游标分页；机审故障时触发风险分级熔断器（高风险未核验外链闭锁留待人审，低风险已核验到店评论降级走规则+异步复检）。
5. **事务型 Outbox 与五投影单调撤回传播（`src/pipeline/propagation.ts`）**
   - 通过 `(objectVersion, seq)` 单调水位驱动 **(1) 读缓存**、**(2) 分片计数**、**(3) 通知正文预览**、**(4) 搜索/向量索引** 与 **(5) AI 评论摘要及 GEO 引用库** 五大投影同步更新与撤回，支持单消费者暂停积压测试、`flush` 补齐与零泄漏审计（`auditZeroLeakage()`）。

---

## 实测对抗压测基线（`Seed = 20261214`）

运行 `npm run bench`（或 `npx comment-101-engine bench`）在 Node 24 下确定性复现：

- **500× 热点并发读防击穿**：`500` 并发读请求归并为 **`1` 次后端查询**（`99.8%` 合并率，`p95 < 10 ms`）。
- **8 分片计数与游标翻页**：`120` 次互动写入（含 `20` 次幂等重试去重），计数漂移 **`0`**，翻页重复 **`0`**、漏条 **`0`**。
- **延迟回调与编辑/删除竞态**：`25` 条并发变更评论上发射 `50` 次延迟 `v1` 回调，**`50/50` 被 `expectedVersion` 拒绝**，旧状态复活 **`0`**。
- **双区词表与反操纵**：内容区误杀 **`0/3 (0.0%)`**，评论区引流拦截 **`100%`**，真实差评保留率 **`100% (3/3)`**，成功隔离 `6` 账号刷赞环（剥离 `18` 条操纵投票）。
- **五投影撤回 SLA 与零泄漏**：`30` 次撤回操作（`435` 次投影投递），**`p95 < 0.05 ms`**，阻断 `50` 次乱序旧版本重放，**搜索命中 `0`、AI 摘要旧引用 `false`、通知预览已脱敏，跨端泄漏 `0`**。
- **CES 陷阱对比**：打卡刷赞实验下天真 `CES` 虚高 **`+281.5%`**，但非补偿护栏直接将其拦截在 **`Stage 1/4`**，无法冒充健康的阶段 4 证据系统。

![五投影撤回传播事故实验室截图](./docs/screenshots/outage-cascade.webp)

![热点并发锁死与单飞防击穿实验室截图](./docs/screenshots/hot-thread.webp)

---

## 快速开始（Node >= 24）

### 作为可嵌入 TypeScript 内核或 CLI 使用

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

### 本地仓库开发

```bash
git clone https://github.com/Liyuk/comment-101-engine.git
cd comment-101-engine
npm ci
npm run check       # 严格类型检查 + 编译 dist/ + 18/18 单元/集成测试 + Seed=20261214 压测
npm run build:demo  # 重新生成 docs/lib/ 与 docs/data/seed-snapshot.json
npm pack --dry-run  # 校验 npm 发布包清单（自动排除 docs/screenshots/ 与 tests/）
```

---

## 贡献与安全治理

- [贡献指南（CONTRIBUTING）](./CONTRIBUTING.md)
- [安全披露策略（SECURITY）](./SECURITY.md)
- [双区词表误杀/绕过反馈](https://github.com/Liyuk/comment-101-engine/issues/new?template=lexicon-false-positive.yml) · [缺陷报告](https://github.com/Liyuk/comment-101-engine/issues/new?template=bug-report.yml)

---

## 开源许可

MIT © 2026 [Liyuk](https://github.com/Liyuk)
