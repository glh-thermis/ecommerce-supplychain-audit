import { createWorker } from 'tesseract.js';
import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  AuditReport,
  CostCalculationResult,
  UploadedImage,
} from '../types/audit';
import { detectInputGaps } from './promptBuilder';

export interface OcrExtractResult {
  rawText: string;
  extractedFields: Partial<AuditInputForm>;
  matchedLabels: string[];
}

const KNOWN_CITIES = [
  '浙江嘉兴平湖',
  '平湖',
  '嘉兴',
  '常熟',
  '南通',
  '晋江',
  '石狮',
  '广州',
  '深圳',
  '东莞',
  '杭州',
  '苏州',
  '泉州',
];

/**
 * 从合并后的 OCR 文本中提取电商单品关键字段
 */
export function parseFieldsFromOcrText(text: string): {
  extractedFields: Partial<AuditInputForm>;
  matchedLabels: string[];
} {
  const normalized = text.replace(/\r/g, '\n');
  const extractedFields: Partial<AuditInputForm> = {};
  const matchedLabels: string[] = [];

  // 1. 营业执照企业全称
  const companyByLabel = normalized.match(
    /(?:企业名称|名称|主体|公司名称)\s*[:：]?\s*([\u4e00-\u9fa5()（）]{4,32}(?:有限公司|有限责任公司|服饰厂|制衣厂|商贸行|经营部|工作室))/
  );
  const companyBySuffix = normalized.match(
    /([\u4e00-\u9fa5()（）]{4,28}(?:有限公司|有限责任公司|服饰厂|制衣厂|商贸行|经营部))/
  );
  const companyMatch = companyByLabel?.[1] ?? companyBySuffix?.[1];
  if (companyMatch) {
    extractedFields.companyName = companyMatch.trim();
    matchedLabels.push('营业执照企业全称');
  }

  // 2. 实付到手价
  const priceMatch = normalized.match(
    /(?:实付|到手价?|券后价?|折后价?|¥|￥)\s*[:：]?\s*(\d{2,5}(?:\.\d{1,2})?)/
  );
  if (priceMatch?.[1]) {
    const val = Number(priceMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      extractedFields.actualPaidPrice = val;
      matchedLabels.push('实付到手价');
    }
  }

  // 3. 发货地
  const shipLabelMatch = normalized.match(
    /(?:发货地|发货城市|产地)\s*[:：]?\s*([\u4e00-\u9fa5]{2,12})/
  );
  if (shipLabelMatch?.[1]) {
    extractedFields.shipFrom = shipLabelMatch[1].trim();
    matchedLabels.push('发货地');
  } else {
    const hitCity = KNOWN_CITIES.find((c) => normalized.includes(c));
    if (hitCity) {
      extractedFields.shipFrom = hitCity;
      matchedLabels.push('发货地');
    }
  }

  // 4. 充绒克重 / 核心参数
  const specParts: string[] = [];
  const downPctMatch = normalized.match(/(\d{2,3}%\s*(?:白鸭绒|灰鸭绒|白鹅绒|灰鹅绒|羽绒))/);
  if (downPctMatch?.[1]) {
    specParts.push(downPctMatch[1].replace(/\s+/g, ''));
  }
  const weightMatch = normalized.match(/充绒量?\s*[:：]?\s*(\d{2,3})\s*[gG克]/);
  if (weightMatch?.[1]) {
    const g = Number(weightMatch[1]);
    if (Number.isFinite(g) && g > 0) {
      extractedFields.specQuantity = g;
      specParts.push(`充绒量 ${g}g`);
    }
  }
  const fabricMatch = normalized.match(
    /(消光尼龙|防钻绒|防水透湿|全棉|长绒棉|磨毛|氮化镓|GaN|10000mAh|20000mAh)/i
  );
  if (fabricMatch?.[1]) {
    specParts.push(fabricMatch[1]);
  }
  if (specParts.length > 0) {
    extractedFields.coreSpecText = specParts.join(' / ');
    matchedLabels.push('核心参数/克重');
  }

  // 5. 品牌 / 款号
  const brandMatch = normalized.match(/品牌\s*[:：]?\s*([^\n]{2,20})/);
  const modelMatch = normalized.match(
    /(?:款号|货号|型号)\s*[:：]?\s*([A-Za-z0-9\-_【】]{2,20})/
  );
  const codeFallback = normalized.match(/\b([A-Z]{2,6}[\-]?\d{2,5})\b/);
  if (brandMatch?.[1] || modelMatch?.[1] || codeFallback?.[1]) {
    const b = brandMatch?.[1]?.trim() ?? '';
    const m = modelMatch?.[1]?.trim() ?? codeFallback?.[1]?.trim() ?? '';
    extractedFields.brandAndModel = [b, m].filter(Boolean).join(' / ');
    matchedLabels.push('品牌/款号');
  }

  // 6. 自动识别品类
  if (/鸭绒|鹅绒|充绒|羽绒服/.test(normalized)) {
    extractedFields.category = 'down_jacket';
  } else if (/四件套|家纺|磨毛|长绒棉|被套/.test(normalized)) {
    extractedFields.category = 'home_textile';
  } else if (/冲锋衣|静水压|压胶|防水透湿/.test(normalized)) {
    extractedFields.category = 'outdoor_apparel';
  } else if (/充电宝|移动电源|氮化镓|电芯|3C|快充/i.test(normalized)) {
    extractedFields.category = 'electronics_3c';
  }

  return { extractedFields, matchedLabels };
}

/**
 * 在浏览器本地对上传图片执行 OCR 识别并提取结构化字段
 */
export async function extractInfoFromImages(
  images: UploadedImage[],
  onProgress?: (pct: number, statusText: string) => void
): Promise<OcrExtractResult> {
  if (images.length === 0) {
    throw new Error('请先上传至少 1 张商品或营业执照截图');
  }

  onProgress?.(5, '正在初始化本地 OCR 引擎（首次加载中文模型约需数秒）...');
  const worker = await createWorker('chi_sim+eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(
          Math.min(95, Math.round(20 + m.progress * 70)),
          `正在识别截图文字（${Math.round(m.progress * 100)}%）...`
        );
      }
    },
  });

  try {
    const texts: string[] = [];
    for (let i = 0; i < images.length; i++) {
      onProgress?.(
        Math.round(((i + 0.2) / images.length) * 85),
        `正在识别第 ${i + 1}/${images.length} 张截图：${images[i].name}`
      );
      const {
        data: { text },
      } = await worker.recognize(images[i].previewUrl);
      if (text?.trim()) {
        texts.push(`--- [${images[i].name}] ---\n${text.trim()}`);
      }
    }

    const rawText = texts.join('\n\n');
    const { extractedFields, matchedLabels } = parseFieldsFromOcrText(rawText);
    onProgress?.(100, '图片识别与字段提取完成');

    return {
      rawText,
      extractedFields,
      matchedLabels,
    };
  } finally {
    await worker.terminate();
  }
}

/**
 * 根据第一页当前表单与成本底线测算，即时生成第二页可用的红绿灯初筛报告
 */
export function buildQuickReportFromForm(
  form: AuditInputForm,
  costResult: CostCalculationResult
): AuditReport {
  const formula = CATEGORY_FORMULAS[form.category];
  const gaps = detectInputGaps(form).map(
    (g) => `${g.label}未补全（${g.tip}）`
  );
  const today = new Date().toISOString().slice(0, 10);
  const qty = typeof form.specQuantity === 'number' ? form.specQuantity : 0;
  const unitPrice =
    typeof form.rawUnitPrice === 'number' ? form.rawUnitPrice : 0;
  const paid =
    typeof form.actualPaidPrice === 'number' ? form.actualPaidPrice : 0;

  return {
    meta: {
      reportId: `LOCAL-${Date.now().toString().slice(-6)}`,
      auditedAt: today,
      brandAndModel: form.brandAndModel || '未命名单品',
      category: form.category,
      shipFrom: form.shipFrom || '未填写',
      actualPaidPrice: paid,
      coreSpecLabel: form.coreSpecText || `${qty}${formula.quantityUnit}`,
      companyName: form.companyName || '未填写企业主体',
    },
    verdict: {
      light: costResult.light,
      headline: `${costResult.verdictLabel}（${form.brandAndModel || '待命名单品'}）`,
      summary: `${costResult.verdictDetail} ${costResult.beltMatchNote}。如需穿透工商注册实缴、关联马甲及近期抽检通报，请复制下方排查指令交由 Agent 联网回填。`,
      confidence: gaps.length === 0 ? 'medium' : 'low',
      dataGaps:
        gaps.length > 0
          ? gaps
          : ['当前为工作台本地初算报告，工商状态与最新监管抽检需由 Agent 联网核验。'],
    },
    companyProfile: {
      legalEntity: form.companyName || '待补全企业全称',
      registrationStatus: '本地初筛占位（需复制 Agent 排查指令联网核验）',
      establishedDate: '待联网核验',
      registeredCapital: '待联网核验',
      businessScope: `待联网核验（品类：${formula.name}）`,
      shellAndVestRisk:
        '建议核对营业执照成立时间、经营范围是否含「生产/制造」以及是否与商标持有人一致，防范多店群空壳马甲。',
      sourceNote: '工作台第一页识图/表单即时生成',
    },
    costBreakdown: {
      industryBelt: `${formula.name}（${costResult.beltMatchNote}）`,
      rawMaterialUnitPrice: `${unitPrice} ${formula.unitPriceUnit}（${formula.unitPriceHint}）`,
      nakedCostMin: costResult.nakedCostMin,
      nakedCostMax: costResult.nakedCostMax,
      fulfillmentAndPlatformCost: formula.fulfillmentBaseline,
      items: [
        {
          name: `核心原料（${qty}${formula.quantityUnit} × ${unitPrice}${formula.unitPriceUnit}）`,
          min: costResult.rawMaterialCost,
          max: costResult.rawMaterialCost,
          basis: '基于工作台输入规格与行情单价实时测算',
        },
        {
          name: '工艺辅料固定项',
          min: formula.baseCraftMin,
          max: formula.baseCraftMax,
          basis: formula.craftDescription,
        },
        {
          name: '最低履约与平台基础扣点',
          min: formula.fulfillmentBaseline,
          max: formula.fulfillmentBaseline,
          basis: '普通快递 + 包装 + 平台基础技术服务费与退货摊销',
        },
      ],
      priceComparisonNote: costResult.verdictDetail,
    },
    regulatoryHazards: formula.commonHazards.map((h, idx) => ({
      severity: idx === 0 ? 'high' : 'medium',
      title: h,
      detail: `「${formula.name}」高频抽检不合格或虚假宣传风险项，建议重点核验。`,
      evidence: '源自 references/category_formulas.md 品类暗雷库',
    })),
    physicalChecklist: [
      {
        step: '1. 核对实物吊牌与水洗标',
        method: '对比详情页宣传材质/规格与衣服/商品本体水洗标、铭牌执行标准。',
        passCriteria: '执行标准、成分含量、生产厂名厂址清晰且与店铺主体一致。',
        failSignal: '三无标签、执行标准过期或关键参数明显缩水。',
      },
      {
        step: '2. 到手物理称重与外观检查',
        method: '对整件商品称重、检查接缝做工/压胶/电芯接缝与气味。',
        passCriteria: '重量与工艺质感符合该品类正常工业标准，无刺鼻异味。',
        failSignal: '明显偏轻、做工粗糙开线或有刺激性化学异味。',
      },
    ],
  };
}
