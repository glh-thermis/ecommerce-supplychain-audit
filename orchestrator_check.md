# 电商单品供应链与成本穿透审计工作台 — 架构与工程隐患只读检查报告 (`orchestrator_check.md`)

- **检查时间**：2026-12-07
- **检查范围**：`d:\004_项目\ecommerce-supplychain-audit`（纯只读静态扫描，未改动任何既有项目文件）
- **静态检查实测基线**：
  - `web/` TypeScript 类型检查（`npx tsc --noEmit -p tsconfig.app.json` 与 `tsconfig.node.json`）：**通过（0 错误）**
  - `server/index.mjs` 语法检查（`node --check server/index.mjs`）：**通过（0 错误）**

---

## 一、目录结构与模块分工梳理

### 1.1 顶层目录结构（排除 `node_modules/`、`.git/`、`dist/`）

```text
ecommerce-supplychain-audit/
├── AGENTS.md                        # 项目级 Agent 协作规范与 AuditReport JSON Schema 契约
├── README.md                        # 项目快速上手说明
├── .gitignore                       # Git 忽略规则（node_modules/、dist/、.env*、*.local 等）
├── server/                          # 本地实时穿透审计后端（零第三方依赖）
│   ├── index.mjs                    # Node.js 原生 HTTP/SSE 服务端（默认 127.0.0.1:8787）
│   ├── .env.local                   # 本地环境密钥配置（未入 Git）
│   └── .env.local.example           # 环境变量配置模板
├── skills/
│   └── ecommerce-supplychain-audit/
│       ├── SKILL.md                 # 4 步排查 SOP 与防幻觉铁律
│       └── references/
│           └── category_formulas.md # 高频品类产业带映射与裸成本公式唯一事实来源（SSOT）
├── reports/                         # 本地审计报告归档目录（JSON）
│   ├── GT309_20261207_021531.json
│   ├── GT309_20261207_022108.json
│   ├── GT309_20261207_023310.json
│   └── UCUB_GT309.json
└── web/                             # Vite + React + TypeScript 前端可视化工作台
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── vite-env.d.ts
        ├── components/
        │   ├── TopBanner.tsx
        │   ├── FeedingPanel.tsx
        │   ├── CostCalculator.tsx
        │   └── ReportPanel.tsx
        ├── data/
        │   ├── categoryFormulas.ts
        │   └── demoReport.ts
        ├── types/
        │   └── audit.ts
        └── utils/
            ├── imageExtractor.ts
            ├── liveAuditClient.ts
            └── promptBuilder.ts
```

### 1.2 核心配置文件说明

| 配置文件 | 关键配置与作用 |
| :--- | :--- |
| `web/package.json` | 项目名 `ecommerce-supplychain-audit-web`，`"type": "module"`，脚本含 `dev` (`vite`)、`build` (`tsc -b && vite build`)、`preview` (`vite preview`)；含 4 个运行时依赖与 5 个开发依赖。根目录无 `package.json`。 |
| `web/vite.config.ts` | 启用 `@vitejs/plugin-react`，配置开发服务器 `server.proxy['/api']` 转发至 `http://127.0.0.1:8787`（`changeOrigin: true`）。 |
| `web/tsconfig.json` / `tsconfig.app.json` / `tsconfig.node.json` | 采用 TypeScript Project References：`tsconfig.app.json` 覆盖 `src/`，开启 `strict`、`noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`、`noUncheckedSideEffectImports`；`tsconfig.node.json` 覆盖 `vite.config.ts`。 |
| `server/.env.local.example` | 定义后端环境变量模板：`PORT`（默认 `8787`）、`DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL`（默认 `deepseek-chat`）、`BOCHA_API_KEY`、`TAVILY_API_KEY`。 |
| `.gitignore` | 忽略 `node_modules/`、`dist/`、`dist-ssr/`、`*.local`、`.env`、`.env.*`（保留 `.env.local.example` 与 `server/.env.local.example`）、`.DS_Store`、`*.bak`。 |

### 1.3 模块职责分工表

| 模块 / 文件 | 职责分工 |
| :--- | :--- |
| `web/src/App.tsx` | 主壳层与全局状态容器：管理双栏目切换（`home` 识图喂料主页 / `calculator` 成本底线计算器）、表单状态、图片列表、报告状态及 SSE 实时审计流生命周期（含取消与滚动定位）。 |
| `web/src/components/TopBanner.tsx` | 顶部独立隔离横幅，展示工作台标题与盾牌标识。 |
| `web/src/components/FeedingPanel.tsx` | 左侧喂料区（拖拽/点击上传最多 3 张截图 + 悬停 `Ctrl+V` 剪贴板粘贴 + `tesseract.js` OCR 触发与进度展示）与右侧详细参数表单、缺口检测告警、本地初算/DeepSeek 实时穿透触发按钮。 |
| `web/src/components/CostCalculator.tsx` | 产业带成本底线实时计算器：与主页表单双向联动，展示核心原料成本、出厂裸成本区间、最低履约保本线、红绿灯判定及品类常见暗雷标签。 |
| `web/src/components/ReportPanel.tsx` | 红绿灯总评卡与 4 大审计模块渲染（工商与马甲档案、成本明细穿透表、监管暗雷预警、到手物理自测清单），支持一键复制 Agent 排查指令、粘贴/上传 JSON/Markdown 报告及导出 JSON。 |
| `web/src/data/categoryFormulas.ts` | 内置 4 大品类（`down_jacket`、`home_textile`、`outdoor_apparel`、`electronics_3c`）公式配置与 `calculateCostVerdict` 计算逻辑，口径对齐 SSOT。 |
| `web/src/data/demoReport.ts` | 内置 `独等 / UCUB【GT309】` 演示表单与演示审计报告。 |
| `web/src/types/audit.ts` | 前后端共享的数据契约 TypeScript 类型定义（`AuditInputForm`、`CategoryFormulaConfig`、`CostCalculationResult`、`AuditReport` 等）。 |
| `web/src/utils/imageExtractor.ts` | 封装 `tesseract.js` 本地 OCR 识别、`parseFieldsFromOcrText` 正则字段回填，以及 `buildQuickReportFromForm` 本地初筛报告生成。 |
| `web/src/utils/liveAuditClient.ts` | `/api/audit/stream` SSE 客户端流解析器，处理 `stage`、`result`、`error` 事件与 `AbortSignal` 取消。 |
| `web/src/utils/promptBuilder.ts` | `detectInputGaps` 缺口检测、`buildAgentAuditPrompt` 排查指令生成、`parseAuditReportInput` 报告 JSON 提取与基础校验。 |
| `server/index.mjs` | 原生 Node.js `http` 后端（默认监听 `127.0.0.1:8787`），提供 `GET /api/health` 与 `POST /api/audit/stream`；读取 `skills/` 下 `SKILL.md` 与 `category_formulas.md`，按配置调用 Bocha/Tavily 联网检索并请求 DeepSeek API，执行 `normalizeAuditReport` 归一化后自动归档至 `reports/`。 |
| `skills/ecommerce-supplychain-audit/` | `SKILL.md` 定义 4 步排查 SOP 与防幻觉铁律；`references/category_formulas.md` 为品类公式唯一事实来源（SSOT）。 |
| `reports/` | 存放历史及后端自动归档的 JSON 审计报告。 |

---

## 二、依赖、硬编码路径与潜在构建隐患排查

### 2.1 依赖核查结论

- **`web/package.json` 依赖清单核查（无冗余依赖）**：
  - `dependencies`：`react`、`react-dom`、`lucide-react`、`tesseract.js` —— 4 项均在 `web/src/` 中有明确导入与调用。
  - `devDependencies`：`@types/react`、`@types/react-dom`、`@vitejs/plugin-react`、`typescript`、`vite` —— 5 项均为构建与类型检查必需依赖。
- **`server/index.mjs` 依赖核查**：
  - 仅使用 Node.js 内置模块（`node:http`、`node:fs`、`node:path`、`node:url`）及原生 `fetch`，零第三方依赖。
- **第三方依赖运行风险提示**：
  - `web/src/utils/imageExtractor.ts` 第 1 行静态导入 `tesseract.js`，并在第 148 行调用 `createWorker('chi_sim+eng', ...)`。该模式一方面会增加主包体积，另一方面首次识别时默认需联网从外部 CDN 拉取 `chi_sim+eng` 语言包，在离线或弱网环境下可能导致 OCR 初始化失败。

### 2.2 硬编码路径与地址核查

| 位置 | 硬编码内容 | 影响评估 |
| :--- | :--- | :--- |
| `README.md:25` | `cd D:\004_项目\ecommerce-supplychain-audit\web` | 硬编码本机绝对路径，跨机器或不同目录克隆后无法直接复制执行。 |
| `web/vite.config.ts:9` | `target: 'http://127.0.0.1:8787'` | 前端开发代理端口写死为 `8787`；若在 `server/.env.local` 中修改 `PORT`，前端 `/api` 请求会代理失败。 |
| `web/src/utils/liveAuditClient.ts:48` | 错误提示写死 `http://127.0.0.1:8787` | 仅作用户排障提示，但端口变更后提示信息会与实际端口不一致。 |
| `server/index.mjs:106,134,586` | Bocha (`api.bochaai.com`)、Tavily (`api.tavily.com`)、DeepSeek (`api.deepseek.com`) API URL 硬编码 | 无法通过环境变量切换自建网关、代理地址或 OpenAI 兼容端点。 |
| **正向确认** | `server/index.mjs:8-22` | `ROOT_DIR`、`REPORTS_DIR`、`SKILL_PATH`、`FORMULAS_PATH` 均使用 `fileURLToPath(import.meta.url)` + `path.resolve/join` 动态计算，无绝对路径硬编码；`server/.env.local` 已被 `.gitignore` 正确排除。 |

### 2.3 潜在构建与工程隐患

1. **[高] `tsconfig.*.tsbuildinfo` 已被 Git 跟踪且未在 `.gitignore` 忽略**
   - `web/tsconfig.app.tsbuildinfo` 与 `web/tsconfig.node.tsbuildinfo` 当前位于 Git 索引中，而 `.gitignore` 未配置 `*.tsbuildinfo`。每次运行 `npm run build`（执行 `tsc -b`）都会改写这两个增量编译缓存文件，导致工作区频繁出现非业务代码的脏改动。
2. **[中] `vite preview` 生产预览缺少 `/api` 代理**
   - `web/vite.config.ts` 仅配置了 `server.proxy`，未配置 `preview.proxy`。执行 `npm run preview` 预览生产构建产物时，调用 `/api/audit/stream` 会直接返回 `404`。
3. **[中] 后端履约成本兜底值与 SSOT 口径不一致**
   - `server/index.mjs:441` 中 `normalizeAuditReport` 对 `costBreakdown.fulfillmentAndPlatformCost` 的兜底默认值为硬编码 `25`（仅对应羽绒服基准），未按 `safeCategory` 映射到对应品类基准（家纺 `18`、冲锋衣 `20`、3C `12`），当模型返回缺失该字段时会出现跨品类口径偏差。
4. **[中] 缺少独立 `typecheck` 脚本与前后端联动启动编排**
   - `web/package.json` 仅在 `build` 中执行 `tsc -b`，缺少独立的 `typecheck` 脚本（如 `tsc --noEmit`）；根目录无 `package.json` 或统一启动脚本，需分别在两个终端手动启动前端与 `node server/index.mjs`。
5. **[低] 文档与实际目录结构存在漂移**
   - `README.md` 与 `AGENTS.md` 的目录职责表中均未记录 `server/` 目录及后端配置/启动流程。
6. **[低] 浏览器 `ObjectURL` 生命周期回收不完整**
   - `web/src/components/FeedingPanel.tsx` 仅在单张移除图片（`removeImage`）时调用 `URL.revokeObjectURL`，未在组件卸载时统一清理残留的预览 URL。

---

## 三、优化建议清单（按优先级排序）

### P0（建议优先处理，防止 Git 污染与联调断联）

1. **清理并忽略 TypeScript 增量缓存文件**：
   - 在 `.gitignore` 中追加 `*.tsbuildinfo`。
   - 执行 `git rm --cached web/tsconfig.app.tsbuildinfo web/tsconfig.node.tsbuildinfo` 将其移出版本控制（保留本地文件）。
2. **统一前端 `/api` 代理配置并兼容 `vite preview`**：
   - 在 `web/vite.config.ts` 中支持通过环境变量（如 `VITE_API_TARGET`，默认 `http://127.0.0.1:8787`）配置代理目标，并同时在 `server.proxy` 与 `preview.proxy` 中生效。

### P1（工程健壮性与口径一致性）

3. **对齐后端兜底履约成本与 SSOT 口径**：
   - 在 `server/index.mjs` 中建立按品类映射的履约基准表（`down_jacket: 25`、`home_textile: 18`、`outdoor_apparel: 20`、`electronics_3c: 12`），替换第 441 行硬编码的 `25`。
4. **增强后端 API 端点可配置性**：
   - 在 `server/index.mjs` 中为 DeepSeek（及可选搜索服务）增加 `DEEPSEEK_BASE_URL` 等环境变量支持，默认保持官方地址不变。
5. **同步更新项目文档**：
   - 修正 `README.md` 中的本机绝对路径为相对路径指引，并在 `README.md` 与 `AGENTS.md` 中补充 `server/` 目录职责及启动说明。

### P2（性能与体验优化）

6. **按需加载 `tesseract.js` 并评估语言包本地化**：
   - 将 `web/src/utils/imageExtractor.ts` 中的 `tesseract.js` 改为动态 `await import('tesseract.js')`，减小首屏 JS 体积；如有内网/离线识别需求，可将 `chi_sim` 语言包托管至 `web/public/`。
7. **完善开发脚本与内存清理**：
   - 在 `web/package.json` 增加 `"typecheck": "tsc -b --noEmit"`（或分别检查 `tsconfig.app.json` / `tsconfig.node.json`）。
   - 在 `FeedingPanel.tsx` 或 `App.tsx` 中补充组件卸载时的 `URL.revokeObjectURL` 清理逻辑。
