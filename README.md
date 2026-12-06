# 电商单品供应链与成本穿透审计工作台

面向个人消费者、选品买手与风控复核人员的轻量级协同工作台：通过 **「网页端喂料与成本底线测算」+「Agent 联网穿透工商与暗雷」+「红绿灯可视化报告」**，在 3 分钟内识别虚标、贴牌马甲与低于物理成本线的低价陷阱。

## 目录结构

```text
ecommerce-supplychain-audit/
├── AGENTS.md                        # 项目级 Agent 协作规范与数据契约
├── README.md                        # 快速上手说明（本文件）
├── skills/
│   └── ecommerce-supplychain-audit/
│       ├── SKILL.md                 # Agent 4 步排查 SOP 与防幻觉铁律
│       └── references/
│           └── category_formulas.md # 高频品类产业带映射与裸成本公式库（SSOT）
├── web/                             # Vite + React + TypeScript 前端工作台
└── reports/                         # 本地审计报告归档（JSON / Markdown）
```

## 快速启动（Web 工作台）

要求：Node.js 24+

```powershell
cd D:\004_项目\ecommerce-supplychain-audit\web
npm install --registry=https://registry.npmmirror.com
npm run dev
```

打开浏览器访问终端输出的地址（通常为 `http://localhost:5173`）。

## 使用闭环（3 步完成审计）

1. **喂料与缺口自检**：在工作台左侧拖入商品价格页、参数页或营业执照截图（仅本地预览，不上传外部服务器），填写品牌款号、发货地、实付价、核心参数与企业全称；系统自动标出缺失的关键核查项。
2. **成本底线实时测算**：选择对应品类（羽绒服、家纺、冲锋衣/鞋服、3C 配件），输入最新原料行情单价与克重/规格，实时计算「出厂裸成本区间」并与实付价自动比对，输出红绿灯判定。
3. **Agent 联网穿透与报告渲染**：
   - 点击 **「一键复制 Agent 排查指令」**，将带缺口标注的 Prompt 发给 AI Agent 进行联网核查（工商、行情、抽检暗雷）。
   - 将 Agent 返回的 JSON 报告粘贴到右侧 **「导入/预览审计报告」** 面板（或保存至 `reports/` 后导入），即可渲染完整的红绿灯总评卡与 4 大审计模块。
   - 页面默认内置 **`独等/UCUB【GT309】`** 演示数据，可直接查看完整效果。
