# AGENTS.md — 电商单品供应链与成本穿透审计工作台

本文件为项目级 Agent 协作规范，所有在本仓库中工作的 AI Agent 与开发者均须严格遵守。

---

## 1. 项目概览与目录职责

本项目旨在构建 **「网页端可视化协同 + 本地实时穿透后端 + Agent 联网审计」** 闭环，用于在 3 分钟内对电商平台单品进行供应链溯源、出厂裸成本底线测算、企业工商及监管暗雷核查。

### 目录职责边界

| 目录 / 文件 | 职责边界 |
| :--- | :--- |
| `web/` | 前端可视化协同工作台（Vite + React + TypeScript）。负责商品截图喂料与本地 OCR（`tesseract.js`）、缺口拦截提示、成本底线实时计算、一键生成 Agent 排查指令、调用本地 SSE 实时审计流，以及导入/渲染红绿灯报告。**不承担联网爬虫或后台抓取任务**。 |
| `server/index.mjs` | 零第三方依赖的本地 Node.js HTTP/SSE 服务（默认监听 `127.0.0.1:8787`）。提供 `GET /api/health` 与 `POST /api/audit/stream`，负责读取 `skills/` 规则、编排联网搜索（Bocha / Tavily）与 DeepSeek 流式推理、归一化报告并自动归档至 `reports/`。 |
| `server/companyProvider.mjs` | 合规企业工商直连模块（阿里云市场 APPCODE 模式）及 72h 本地缓存读写（`server/cache/`），提取马甲与空壳风险信号。 |
| `server/.env.local.example` | 后端环境变量模板（`PORT`、`DEEPSEEK_API_KEY`、`BOCHA_API_KEY`、`TAVILY_API_KEY`、`ALIYUN_COMPANY_*` 等）；本地实际密钥存放在不入库的 `server/.env.local`。 |
| `skills/ecommerce-supplychain-audit/` | 供应链审计核心方法论与 SOP 定义。包含 `SKILL.md`（4 步排查 SOP、防幻觉铁律、输出契约引用）与 `references/category_formulas.md`。 |
| `skills/ecommerce-supplychain-audit/references/category_formulas.md` | **品类公式的唯一事实来源（Single Source of Truth, SSOT）**。所有产业带映射、原料克价口径、加工费/辅料/物流/平台扣点基准均以此文件为准；若前端预置公式或后端兜底口径调整，必须同步对齐。 |
| `reports/` | 本地审计报告归档目录。**仅 `reports/UCUB_GT309.json` 作为官方示例报告入库**，其余日常运行生成的 `.json`/`.md` 报告由 `.gitignore` 自动忽略。 |

---

## 2. 环境、常用命令与改后验收门禁

- **运行时基线**：Node.js `v24.x`（当前实测 `v24.16.0`）、npm `11.x`
- **编码标准**：全项目源码、配置与文档统一使用 **UTF-8** 编码（无 BOM）。

### 常用开发命令

```powershell
# 1. 前端依赖安装与启动（在 web/ 目录下执行，严禁修改全局 npm 配置）
cd web
npm install --registry=https://registry.npmmirror.com
npm run dev      # 启动 Vite 开发服务器（默认 5173，/api 代理至 127.0.0.1:8787）
npm run build    # TypeScript 类型检查（tsc -b）与生产构建

# 2. 本地实时审计后端启动（在仓库根目录执行）
# 首次运行前需复制 server/.env.local.example 为 server/.env.local 并按需填写密钥
node server/index.mjs
```

### 改后验收门禁（Definition of Done）

所有代码改动完成后，必须按影响范围执行对应验证并确认 0 报错：

1. **改动前端（`web/`）**：执行 `cd web; npm run build`，确认 `tsc -b` 与 `vite build` 均无报错。
2. **改动后端（`server/`）**：执行 `node --check server/index.mjs` 与 `node --check server/companyProvider.mjs` 语法检查；涉及路由或环境配置改动时，启动服务并探活 `GET /api/health`。
3. **改动品类公式或报告契约**：必须同步核对以下四处口径一致：
   - `skills/ecommerce-supplychain-audit/references/category_formulas.md`（业务口径 SSOT）
   - `web/src/data/categoryFormulas.ts`（前端计算器预置公式）
   - `web/src/types/audit.ts`（TypeScript 数据契约）
   - `server/index.mjs`（Prompt 组装与 `normalizeAuditReport` 归一化逻辑）

---

## 3. 双模式人机协同工作流与数据契约

本项目支持以下两种并行闭环，最终均产出统一格式的审计报告并由 `web/` 渲染：

- **模式 A：手工 Agent 协同闭环（零后端配置可用）**
  1. 用户在 `web/` 上传 1~3 张商品截图（本地预览与 OCR 提取）并填写核心参数；
  2. 系统检测信息缺口后生成带缺口标注的 **Agent 排查指令（Prompt）**；
  3. Agent 严格按 `skills/ecommerce-supplychain-audit/SKILL.md` 的 4 步 SOP 联网核查并输出标准 JSON（可归档至 `reports/`）；
  4. 用户将 JSON 粘贴或导入 `web/` 渲染红绿灯报告。
- **模式 B：本地 Node SSE 实时穿透闭环（`server/`）**
  1. 前端通过 `/api/audit/stream` 向本地 `server/index.mjs` 发起流式审计请求；
  2. 后端加载 `SKILL.md` 与 `category_formulas.md`，按配置调用 Bocha/Tavily 联网检索 + 阿里云工商直连（优先命中 `server/cache/` 72h 缓存）+ DeepSeek 推理，实时推送 `stage` / `result` / `error` SSE 事件；
  3. 后端执行 `normalizeAuditReport` 归一化并自动保存至 `reports/`，前端即时渲染。

### 标准审计报告数据契约（核心结构速查）

完整 TypeScript 类型定义以 `web/src/types/audit.ts`（`AuditReport`）为代码级基准，后端归一化逻辑见 `server/index.mjs` 的 `normalizeAuditReport`。顶层必须包含以下 6 个字段：

| 顶层字段 | 关键子字段与枚举约束 | 防幻觉与口径要求 |
| :--- | :--- | :--- |
| `meta` | `reportId`, `auditedAt`, `brandAndModel`, `category` (`down_jacket \| home_textile \| outdoor_apparel \| electronics_3c`), `shipFrom`, `actualPaidPrice` (number), `coreSpecLabel`, `companyName` | 必须与输入参数对齐；未提供字段不得伪造。 |
| `verdict` | `light` (`red \| yellow \| green`), `headline`, `summary`, `confidence` (`high \| medium \| low`), `dataGaps` (`string[]`) | 实付价低于 `nakedCostMin + fulfillmentAndPlatformCost` 必判 `red`；存在关键缺口须写入 `dataGaps` 且 `confidence` 降级。 |
| `companyProfile` | `legalEntity`, `registrationStatus`, `establishedDate`, `registeredCapital`, `businessScope`, `shellAndVestRisk`, `sourceNote` | 必须标注信息来源与核验日期；查无结果或未核验时如实填写 `"未核实（原因）"`。 |
| `costBreakdown` | `industryBelt`, `rawMaterialUnitPrice`, `nakedCostMin`, `nakedCostMax`, `fulfillmentAndPlatformCost`, `items` (`{name, min, max, basis}[]`), `priceComparisonNote` | 原料与加工费口径必须引用 `category_formulas.md`，明确给出实付价与成本底线比对结论。 |
| `regulatoryHazards` | `Array<{severity: 'high' \| 'medium' \| 'low', title, detail, evidence}>` | 注明监管抽检通报、常见虚标手法及核查依据。 |
| `physicalChecklist` | `Array<{step, method, passCriteria, failSignal}>` | 输出 3~5 条消费者无需专业仪器即可执行的到手物理核验动作。 |

---

## 4. Git 版本管理与提交规范

1. **禁止入库清单**：严禁将以下文件加入 Git 版本控制（已由 `.gitignore` 拦截，切勿强制 `git add -f`）：
   - 编译与运行缓存：`*.tsbuildinfo`、`dist/`、`node_modules/`、`server/cache/`
   - 本地密钥与环境文件：`server/.env.local`、`.env`、`.env.*`（仅保留 `.env.local.example` 模板）
   - 运行与临时产物：`reports/` 下除 `reports/UCUB_GT309.json` 外的日常审计报告、临时诊断文档（如 `orchestrator_check.md`）
2. **提交规范（Conventional Commits）**：
   - 使用语义化前缀：`feat:`（新功能）、`fix:`（缺陷修复）、`refactor:`（重构）、`style:`（样式/排版）、`docs:`（文档）、`chore:`（工程配置/构建/依赖）。
   - 保持单次提交单一职责：勿将文档重构、`.gitignore` 调整与业务代码改动混在同一个 commit 中。
3. **分支与里程碑 Tag 策略**：
   - 日常小修与文档同步可在主干提交；涉及架构拆分、新外部 API 接入或 UI 大重构时，建议拉取 `feat/<模块>` 或 `refactor/<主题>` 分支自测通过后再合并。
   - 重大功能里程碑验收通过后，统一打语义化 Annotated Tag（如 `v0.5.0`），便于快速回溯。

---

## 5. 代码规范、付费 API 与安全硬边界

1. **统一编码**：所有代码、配置文件、Markdown、JSON 均须使用 UTF-8 编码（无 BOM）。
2. **严禁爬虫代码**：严禁在 `web/`、`server/` 或任何脚本中编写针对电商平台（淘宝/拼多多/抖音/1688 等）或工商平台（企查查/天眼查/国家企业信用信息公示系统等）的自动化爬虫、逆向签名或绕过反爬代码。联网核查仅限合规 API、合法搜索或用户人工喂料完成。
3. **外部付费 API 与本地服务安全红线**：
   - 严禁在自动化测试、循环脚本中绕过 `server/cache/` 频繁调用付费接口（如阿里云工商 APPCODE、DeepSeek、Bocha/Tavily）。
   - 服务端日志与返回给前端的报错信息中，严禁透出任何 `API_KEY`、`APPCODE` 或内部敏感凭证。
   - 本地后端默认仅允许绑定 `127.0.0.1` 回环地址，禁止无鉴权直接暴露至公网。
4. **Git 与系统安全红线**：
   - 严禁在仓库中硬编码或提交任何 API Key、Token、Cookie、个人隐私凭证。
   - 严禁未经用户明确指令执行 `git push`、`git reset --hard`、`git clean -fd`。
   - 严禁修改系统级或全局 `npm` / `git` 代理配置。
