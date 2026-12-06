import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  AuditReport,
  CostCalculationResult,
} from '../types/audit';

export interface InputGap {
  field: keyof AuditInputForm;
  label: string;
  tip: string;
}

export function detectInputGaps(form: AuditInputForm): InputGap[] {
  const gaps: InputGap[] = [];
  if (!form.brandAndModel.trim()) {
    gaps.push({
      field: 'brandAndModel',
      label: '品牌 / 款号',
      tip: '10秒补全：复制商品标题中的品牌名与型号/货号（如 UCUB GT309）',
    });
  }
  if (!form.shipFrom.trim()) {
    gaps.push({
      field: 'shipFrom',
      label: '发货地',
      tip: '10秒补全：查看商品详情页「发货地/物流」城市（用于匹配产业带）',
    });
  }
  if (form.actualPaidPrice === '' || form.actualPaidPrice <= 0) {
    gaps.push({
      field: 'actualPaidPrice',
      label: '实付价',
      tip: '10秒补全：填写叠加优惠券/满减后的最终到手价（元）',
    });
  }
  if (!form.coreSpecText.trim()) {
    gaps.push({
      field: 'coreSpecText',
      label: '核心参数描述',
      tip: '10秒补全：填写详情页标称的核心材质/克重/容量（如 90%白鸭绒 180g）',
    });
  }
  if (!form.companyName.trim()) {
    gaps.push({
      field: 'companyName',
      label: '营业执照企业全称',
      tip: '10秒补全：点击店铺首页「店铺信息/资质证照」查看企业全称',
    });
  }
  return gaps;
}

export function buildAgentAuditPrompt(
  form: AuditInputForm,
  costResult: CostCalculationResult,
  imageCount: number
): string {
  const formula = CATEGORY_FORMULAS[form.category];
  const gaps = detectInputGaps(form);
  const gapSection =
    gaps.length > 0
      ? gaps.map((g) => `- [缺口] ${g.label}：${g.tip}`).join('\n')
      : '- 无关键字段缺口，可全链路穿透核查。';

  return `请严格按照本项目的 \`skills/ecommerce-supplychain-audit/SKILL.md\` 4 步 SOP 与 \`references/category_formulas.md\` 公式库，对以下电商单品执行联网供应链与成本穿透审计，并按 \`AGENTS.md\` 第 3 节的 JSON Schema 输出标准报告：

### 1. 待审计单品喂料信息
- **品牌/款号**：${form.brandAndModel || '【缺失】'}
- **所属品类**：${formula.name}
- **发货地**：${form.shipFrom || '【缺失】'}
- **实付价**：${form.actualPaidPrice !== '' ? `¥${form.actualPaidPrice}` : '【缺失】'}
- **核心参数**：${form.coreSpecText || '【缺失】'}
- **营业执照企业全称**：${form.companyName || '【缺失】'}
- **用户已附加本地截图数**：${imageCount} 张（如我方在对话中附带截图，请结合图片文字一起核验）

### 2. 工作台成本底线初算参考
- **测算参数**：${formula.quantityLabel} = ${form.specQuantity || 0}${formula.quantityUnit}，${formula.unitPriceLabel} = ${form.rawUnitPrice || 0}${formula.unitPriceUnit}
- **出厂裸成本区间**：¥${costResult.nakedCostMin} ~ ¥${costResult.nakedCostMax}（含最低履约线后底线：¥${costResult.totalFloorMin}）
- **初步红绿灯**：${costResult.verdictLabel}（${costResult.beltMatchNote}）

### 3. 当前信息缺口标注（防幻觉要求）
${gapSection}

### 4. 输出要求
1. 联网核查「营业执照企业全称」的工商注册时间、资本、经营范围及马甲关联风险；核查近期最新大宗原料行情价；核查该品类/品牌近 1 年市场监管抽检暗雷。
2. 凡未提供或无法核实的字段，严禁编造，必须在 \`verdict.dataGaps\` 中显式声明。
3. 最终仅输出一个完整的 \`json\` 代码块（严格匹配 \`AuditReport\` Schema），方便我一键导入工作台渲染。`;
}

export function parseAuditReportInput(raw: string): {
  report?: AuditReport;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: '请先粘贴 Agent 返回的 JSON 报告内容' };
  }

  let jsonCandidate = trimmed;
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    jsonCandidate = fencedMatch[1].trim();
  }

  try {
    const parsed = JSON.parse(jsonCandidate) as Partial<AuditReport>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.meta ||
      !parsed.verdict ||
      !parsed.companyProfile ||
      !parsed.costBreakdown
    ) {
      return {
        error:
          'JSON 结构不完整：缺少 meta、verdict、companyProfile 或 costBreakdown 字段',
      };
    }
    return { report: parsed as AuditReport };
  } catch (err) {
    return {
      error: `JSON 解析失败：${err instanceof Error ? err.message : '格式错误'}`,
    };
  }
}
