import type { AuditInputForm, AuditReport } from '../types/audit';

export const DEMO_INPUT_FORM: AuditInputForm = {
  brandAndModel: '独等 / UCUB【GT309】',
  shipFrom: '浙江嘉兴平湖',
  actualPaidPrice: 169,
  category: 'down_jacket',
  coreSpecText: '90%白鸭绒 / 充绒量 180g / 消光尼龙防钻绒面料',
  specQuantity: 180,
  rawUnitPrice: 0.52,
  companyName: '平湖市独等服饰有限公司（示例待核验）',
};

export const DEMO_AUDIT_REPORT: AuditReport = {
  meta: {
    reportId: 'UCUB-GT309-DEMO',
    auditedAt: '2026-12-07',
    brandAndModel: '独等 / UCUB【GT309】',
    category: 'down_jacket',
    shipFrom: '浙江嘉兴平湖',
    actualPaidPrice: 169,
    coreSpecLabel: '90%白鸭绒 180g',
    companyName: '平湖市独等服饰有限公司（示例待核验）',
  },
  verdict: {
    light: 'red',
    headline: '高危预警：实付 ¥169 跌破 180g 90%白鸭绒物理成本底线',
    summary:
      '按 90% 白鸭绒行情约 0.52 元/g 测算，仅 180g 原料绒成本已达 93.6 元；叠加面料胆布、辅料车缝与最低履约扣点，真货出厂底线约 199 元。当前 169 元到手价明显倒挂，需高度警惕「飞丝充绒」或「克重虚标」。',
    confidence: 'medium',
    dataGaps: [
      '示例主体「平湖市独等服饰有限公司」为演示占位名称，实际下单前需核对店铺营业执照原图企业全称。',
      '未见商品水洗标与第三方质检报告（GB/T 14272-2021）实拍图。',
    ],
  },
  companyProfile: {
    legalEntity: '平湖市独等服饰有限公司（示例档案）',
    registrationStatus: '演示数据（请复制指令由 Agent 联网核验真实执照）',
    establishedDate: '待核验',
    registeredCapital: '待核验',
    businessScope: '服装服饰制造、针纺织品销售（示例占位）',
    shellAndVestRisk:
      '平湖产业带常见「小微电商商贸行 + 贴牌公版吊牌」模式。若执照经营范围无「生产/制造」且成立不足 1 年，大概率为多店群分销马甲，售后退换与质保能力较弱。',
    sourceNote: '工作台内置演示数据（UCUB GT309）',
  },
  costBreakdown: {
    industryBelt: '浙江平湖（中国羽绒服核心贴牌产区）',
    rawMaterialUnitPrice: '90% 白鸭绒参考 0.52 元/g（区间 0.45~0.60 元/g）',
    nakedCostMin: 174,
    nakedCostMax: 239,
    fulfillmentAndPlatformCost: 25,
    items: [
      {
        name: '核心原料（90%白鸭绒 × 180g）',
        min: 81,
        max: 108,
        basis: '按 0.45~0.60 元/g 大宗行情测算（演示均值 0.52 元/g = 93.6 元）',
      },
      {
        name: '面料 + 里料 + 防绒胆布',
        min: 35,
        max: 65,
        basis: '平湖常规消光尼龙/高密涤纶防钻绒面料标准',
      },
      {
        name: '辅料 + 充绒车缝工费 + 后整包装',
        min: 45,
        max: 80,
        basis: '含拉链、四合扣、充绒机工费及检针包装',
      },
      {
        name: '最低履约与平台基础扣点',
        min: 25,
        max: 25,
        basis: '普通快递 + 包装纸箱 + 5%~8% 平台扣点与退货摊销',
      },
    ],
    priceComparisonNote:
      '实付价 ¥169 < 最低成本+履约底线 ¥199（按均值绒价），价格倒挂 ¥30 以上，常规商业逻辑下无法覆盖真 90% 白鸭绒 180g 成本。',
  },
  regulatoryHazards: [
    {
      severity: 'high',
      title: '羽绒「飞丝/粉碎毛」替代绒子',
      detail:
        '低价爆款羽绒服最常见降本手段：在 90% 标称中掺入大量粉碎毛或化纤丝，外观蓬松但保暖性差、极易钻绒结块。',
      evidence: '多省市监局羽绒服专项抽检高频不合格项（GB/T 14272-2021）',
    },
    {
      severity: 'medium',
      title: '充绒量虚标与旧国标吊牌混用',
      detail:
        '详情页宣称 180g 充绒，实际仅 110g~130g；或吊牌仍印制旧版 GB/T 14272-2011（含绒量口径），规避新国标对「绒子含量」的严格考核。',
      evidence: '平湖/常熟低价走量款常见合规风险点',
    },
  ],
  physicalChecklist: [
    {
      step: '1. 摸捏回弹与硬梗检查',
      method: '用手隔布料轻捏袖口、下摆及前胸充绒格，感受内部填充物形态并用力按压后松手。',
      passCriteria: '手感柔软细腻、几乎摸不到粗硬羽毛梗，按压后 2~3 秒内迅速回弹蓬松。',
      failSignal: '能明显摸到扎手硬梗、团块感，或松手后回弹缓慢/扁塌（疑似飞丝或粉碎毛）。',
    },
    {
      step: '2. 强光透视与拍打测钻绒',
      method: '用手机手电筒紧贴面料背面透光观察，并在深色衣物表面用力拍打接缝处 10 下。',
      passCriteria: '透光下绒朵分布均匀、无大面积空白透光区；拍打后接缝处无明显绒丝钻出。',
      failSignal: '透光可见大量细碎短丝或明显空格，拍打一次即冒出多根短毛。',
    },
    {
      step: '3. 核对水洗标执行标准',
      method: '翻看衣服内侧缝制的水洗标（非外挂纸质吊牌），核对执行标准与充绒量。',
      passCriteria: '水洗标清晰印有「GB/T 14272-2021」、绒子含量 ≥85% 及具体尺码对应充绒克重。',
      failSignal: '水洗标模糊、无具体充绒克重、或仅标注企业标准/旧标 GB/T 14272-2011。',
    },
  ],
};
