import type {
  CategoryFormulaConfig,
  CategoryId,
  CostCalculationResult,
} from '../types/audit';

/**
 * 品类公式与产业带映射（与 skills/ecommerce-supplychain-audit/references/category_formulas.md 对齐）
 */
export const CATEGORY_FORMULAS: Record<CategoryId, CategoryFormulaConfig> = {
  down_jacket: {
    id: 'down_jacket',
    name: '羽绒服（平湖 / 常熟）',
    belts: ['平湖', '嘉兴', '常熟', '苏州', '杭州'],
    quantityLabel: '充绒克重',
    quantityUnit: 'g',
    unitPriceLabel: '原料绒克价',
    unitPriceUnit: '元/g',
    defaultQuantity: 180,
    defaultUnitPrice: 0.52,
    unitPriceHint: '90%白鸭绒参考 0.45~0.60 元/g；90%白鹅绒参考 0.85~1.15 元/g',
    baseCraftMin: 80,
    baseCraftMax: 145,
    craftDescription: '面料/胆布(35~65元) + 辅料/车缝/后整(45~80元)',
    fulfillmentBaseline: 25,
    commonHazards: [
      '飞丝/粉碎毛冒充绒子',
      '充绒克重虚标（少充 20%~40%）',
      '吊牌用 GB/T 14272-2011 旧标冒充 2021 新标',
    ],
  },
  home_textile: {
    id: 'home_textile',
    name: '家纺床品（南通）',
    belts: ['南通', '海门', '通州', '叠石桥'],
    quantityLabel: '套件用料重量',
    quantityUnit: 'kg',
    unitPriceLabel: '面料单价',
    unitPriceUnit: '元/kg',
    defaultQuantity: 2.3,
    defaultUnitPrice: 42,
    unitPriceHint: '全棉参考 32~55 元/kg；化纤磨毛参考 12~18 元/kg',
    baseCraftMin: 28,
    baseCraftMax: 55,
    craftDescription: '印染 + 裁剪车缝 + 包装(28~55元)',
    fulfillmentBaseline: 18,
    commonHazards: [
      '聚酯纤维冒充「水洗棉/冰丝棉/天丝」',
      '色牢度不达标或 pH 值超标',
    ],
  },
  outdoor_apparel: {
    id: 'outdoor_apparel',
    name: '冲锋衣 / 鞋服（晋江 / 广州）',
    belts: ['晋江', '石狮', '泉州', '广州', '东莞', '佛山'],
    quantityLabel: '主面料用量',
    quantityUnit: '米',
    unitPriceLabel: '复合面料单价',
    unitPriceUnit: '元/米',
    defaultQuantity: 2.5,
    defaultUnitPrice: 28,
    unitPriceHint: '国产 TPU 复合防水面料参考 18~38 元/米',
    baseCraftMin: 55,
    baseCraftMax: 105,
    craftDescription: '压胶/防水拉链 + 内胆 + 车缝工费(55~105元)',
    fulfillmentBaseline: 20,
    commonHazards: [
      '宣称暴雨级但接缝无压胶条',
      '普通防泼水涂层（洗 3 次失效）冒充 ePTFE 薄膜',
    ],
  },
  electronics_3c: {
    id: 'electronics_3c',
    name: '3C 配件（深圳 / 东莞）',
    belts: ['深圳', '东莞', '惠州', '中山'],
    quantityLabel: '核心规格组数',
    quantityUnit: '组',
    unitPriceLabel: '电芯/方案单价',
    unitPriceUnit: '元/组',
    defaultQuantity: 2,
    defaultUnitPrice: 18,
    unitPriceHint: '10000mAh A 品电芯约 14~22 元/组；65W GaN 主控约 22~35 元',
    baseCraftMin: 16,
    baseCraftMax: 32,
    craftDescription: 'PCBA 保护板 + V0 阻燃外壳 + 老化测试 + 3C 摊销(16~32元)',
    fulfillmentBaseline: 12,
    commonHazards: [
      '拆机二手电芯/B 品电芯虚标容量',
      '无有效 3C 强制认证或套用他人证书',
    ],
  },
};

export function calculateCostVerdict(
  category: CategoryId,
  quantity: number,
  unitPrice: number,
  actualPaidPrice: number | '',
  shipFrom: string
): CostCalculationResult {
  const formula = CATEGORY_FORMULAS[category];
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const safePrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;

  const rawMaterialCost = Number((safeQty * safePrice).toFixed(1));
  const nakedCostMin = Math.round(rawMaterialCost + formula.baseCraftMin);
  const nakedCostMax = Math.round(rawMaterialCost + formula.baseCraftMax);
  const totalFloorMin = nakedCostMin + formula.fulfillmentBaseline;

  const trimmedShip = shipFrom.trim();
  const isBeltMatch =
    trimmedShip.length > 0 &&
    formula.belts.some((b) => trimmedShip.includes(b));

  const beltMatchNote = !trimmedShip
    ? '未填发货地，无法判断产业带直发属性'
    : isBeltMatch
      ? `发货地「${trimmedShip}」命中核心产业带（${formula.belts.slice(0, 2).join('/')}）`
      : `发货地「${trimmedShip}」非该品类核心产业带，警惕异地串货或二次贴牌`;

  if (actualPaidPrice === '' || actualPaidPrice <= 0) {
    return {
      rawMaterialCost,
      nakedCostMin,
      nakedCostMax,
      totalFloorMin,
      light: 'yellow',
      verdictLabel: '待补全实付价',
      verdictDetail: `真货出厂裸成本约 ¥${nakedCostMin}~¥${nakedCostMax}（含最低履约底线 ¥${totalFloorMin}），请填写实付价以完成比对。`,
      beltMatchNote,
    };
  }

  if (actualPaidPrice < totalFloorMin) {
    return {
      rawMaterialCost,
      nakedCostMin,
      nakedCostMax,
      totalFloorMin,
      light: 'red',
      verdictLabel: '高危：低于物理成本线',
      verdictDetail: `实付价 ¥${actualPaidPrice} 低于最低成本+履约底线 ¥${totalFloorMin}（差额 ¥${Math.round(totalFloorMin - actualPaidPrice)}），存在极高虚标/减配/劣质原料概率。`,
      beltMatchNote,
    };
  }

  const rationalCeiling = Math.round((nakedCostMax + formula.fulfillmentBaseline) * 2.2);
  if (actualPaidPrice <= rationalCeiling) {
    return {
      rawMaterialCost,
      nakedCostMin,
      nakedCostMax,
      totalFloorMin,
      light: 'green',
      verdictLabel: '合理走量区间',
      verdictDetail: `实付价 ¥${actualPaidPrice} 高于物理成本底线 ¥${totalFloorMin}，处于工厂直供或常规电商品牌合理毛利带。`,
      beltMatchNote,
    };
  }

  return {
    rawMaterialCost,
    nakedCostMin,
    nakedCostMax,
    totalFloorMin,
    light: 'yellow',
    verdictLabel: '高品牌溢价 / 需核验质价比',
    verdictDetail: `实付价 ¥${actualPaidPrice} 显著高于出厂裸成本区间（¥${nakedCostMin}~¥${nakedCostMax}），请重点核验品牌授权、面料等级与售后保障是否匹配溢价。`,
    beltMatchNote,
  };
}
