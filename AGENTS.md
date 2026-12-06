# AGENTS.md — 电商单品供应链与成本穿透审计工作台

本文件为项目级 Agent 协作规范，所有在本仓库中工作的 AI Agent 与开发者均须严格遵守。

---

## 1. 项目概览与目录职责

本项目旨在构建「网页端可视化协同 + Agent 联网穿透」闭环，用于对电商平台单品进行供应链溯源、出厂裸成本底线测算、企业工商及监管暗雷核查。

### 目录职责边界

| 目录 / 文件 | 职责边界 |
| :--- | :--- |
| `web/` | 前端可视化协同工作台（Vite + React + TypeScript）。负责商品截图喂料、缺口拦截提示、成本底线实时计算、一键生成 Agent 排查指令，以及导入/渲染审计报告。**不承担联网爬虫或后台抓取任务**。 |
| `skills/ecommerce-supplychain-audit/` | 供应链审计核心方法论与SOP定义。包含 `SKILL.md`（4步排查 SOP、防幻觉铁律、标准输出 Schema）与 `references/category_formulas.md`。 |
| `skills/ecommerce-supplychain-audit/references/category_formulas.md` | **品类公式的唯一事实来源（Single Source of Truth, SSOT）**。所有产业带映射、原料克价口径、加工费/辅料/物流/平台扣点基准均以此文件为准；若前端预置公式发生调整，必须同步更新此文档（或以此文档为基准同步至 `web/src/data/`）。 |
| `reports/` | 本地审计报告归档目录，存放 Agent 联网核查后回填的 `.json` 与 `.md` 报告，供网页端加载或人工复核。 |

---

## 2. 环境与常用命令

- **运行时基线**：Node.js `v24.x`（当前实测 `v24.16.0`）、npm `11.x`
- **编码标准**：全项目源码与文档统一使用 **UTF-8** 编码（无 BOM）。

### 前端常用命令（均在 `web/` 目录下执行）

```bash
# 1. 安装依赖（优先使用国内镜像源直连，严禁修改全局 npm 配置）
cd web
npm install --registry=https://registry.npmmirror.com

# 2. 启动本地开发服务器
npm run dev

# 3. TypeScript 类型检查与生产构建
npm run build
```

---

## 3. 人机协同工作流与数据契约

本项目采用三段式人机协同闭环：

1. **网页端喂料与指令生成（Human → Prompt/JSON）**
   - 用户在 `web/` 上传 1~3 张商品截图并填写关键参数（品牌/款号、发货地、实付价、品类、核心参数、企业全称）。
   - 系统自动检测信息缺口并生成带缺口标注的 **Agent 排查指令（Prompt）** 或导出结构化输入 JSON。
2. **Agent 联网穿透与回填（Agent → `reports/`）**
   - Agent 接收指令后，严格按照 `skills/ecommerce-supplychain-audit/SKILL.md` 的 4 步 SOP 联网核查：工商注册与关联马甲、当前原料大宗行情价、行业/市场监管抽检暗雷、物理自测要点。
   - 核查结果须按下方 **标准审计报告 JSON Schema** 输出并归档至 `reports/<品牌>_<款号>.json`（可选同步生成同名 `.md`）。
3. **网页端渲染红绿灯报告（`reports/` → Web UI）**
   - 用户将 Agent 返回的 JSON 粘贴或导入网页端，界面自动渲染「红绿灯总评卡 + 4 大审计模块」。

### 标准审计报告 JSON Schema（数据格式契约）

```json
{
  "meta": {
    "reportId": "string (如 UCUB-GT309-20261207)",
    "auditedAt": "string (ISO-8601 或 YYYY-MM-DD)",
    "brandAndModel": "string (品牌/款号)",
    "category": "down_jacket | home_textile | outdoor_apparel | electronics_3c",
    "shipFrom": "string (发货地)",
    "actualPaidPrice": 0,
    "coreSpecLabel": "string (核心参数描述，如 90%白鸭绒 180g)",
    "companyName": "string (营业执照企业全称)"
  },
  "verdict": {
    "light": "red | yellow | green",
    "headline": "string (一句话红绿灯总评标题)",
    "summary": "string (核心结论摘要，需明确成本线比对与风险点)",
    "confidence": "high | medium | low",
    "dataGaps": ["string (未能核实的信息缺口列表)"]
  },
  "companyProfile": {
    "legalEntity": "string (工商核验全称)",
    "registrationStatus": "string (存续/注销/经营异常等)",
    "establishedDate": "string (成立日期)",
    "registeredCapital": "string (注册资本)",
    "businessScope": "string (经营范围摘要)",
    "shellAndVestRisk": "string (马甲关联/贴牌代工/空壳风险评估)",
    "sourceNote": "string (信息来源与核验日期)"
  },
  "costBreakdown": {
    "industryBelt": "string (匹配产业带，如 浙江平湖 / 江苏常熟)",
    "rawMaterialUnitPrice": "string (引用行情价及单位)",
    "nakedCostMin": 0,
    "nakedCostMax": 0,
    "fulfillmentAndPlatformCost": 0,
    "items": [
      {
        "name": "string (成本项名称)",
        "min": 0,
        "max": 0,
        "basis": "string (测算依据)"
      }
    ],
    "priceComparisonNote": "string (实付价 vs 裸成本底线比对结论)"
  },
  "regulatoryHazards": [
    {
      "severity": "high | medium | low",
      "title": "string (暗雷/风险标题)",
      "detail": "string (具体监管抽检通报、虚标手法或投诉高发点)",
      "evidence": "string (核查来源或判定依据)"
    }
  ],
  "physicalChecklist": [
    {
      "step": "string (自测步骤名称)",
      "method": "string (到手后可执行的物理检查方法)",
      "passCriteria": "string (合格/真货特征)",
      "failSignal": "string (翻车/假货/虚标特征)"
    }
  ]
}
```

---

## 4. 代码规范与硬边界

1. **统一编码**：所有代码、配置文件、Markdown、JSON 均须使用 UTF-8 编码。
2. **严禁爬虫代码**：严禁在 `web/` 或任何脚本中编写针对电商平台（淘宝/拼多多/抖音/1688 等）或工商平台（企查查/天眼查/国家企业信用信息公示系统等）的自动化爬虫、逆向签名或绕过反爬代码。联网核查仅限 Agent 通过合规搜索或用户人工喂料完成。
3. **安全与 Git 红线**：
   - 严禁在仓库中硬编码或提交任何 API Key、Token、Cookie、个人隐私凭证。
   - 严禁执行未授权的 `git push`、`git reset --hard`、`git clean -fd`。
   - 严禁修改系统级或全局 `npm` / `git` 代理配置。
