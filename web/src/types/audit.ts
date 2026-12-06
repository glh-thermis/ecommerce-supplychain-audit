export type CategoryId =
  | 'down_jacket'
  | 'home_textile'
  | 'outdoor_apparel'
  | 'electronics_3c';

export type TrafficLight = 'red' | 'yellow' | 'green';

export interface AuditInputForm {
  brandAndModel: string;
  shipFrom: string;
  actualPaidPrice: number | '';
  category: CategoryId;
  coreSpecText: string;
  specQuantity: number | '';
  rawUnitPrice: number | '';
  companyName: string;
}

export interface UploadedImage {
  id: string;
  name: string;
  previewUrl: string;
  sizeKB: number;
}

export interface CategoryFormulaConfig {
  id: CategoryId;
  name: string;
  belts: string[];
  quantityLabel: string;
  quantityUnit: string;
  unitPriceLabel: string;
  unitPriceUnit: string;
  defaultQuantity: number;
  defaultUnitPrice: number;
  unitPriceHint: string;
  baseCraftMin: number;
  baseCraftMax: number;
  craftDescription: string;
  fulfillmentBaseline: number;
  commonHazards: string[];
}

export interface CostCalculationResult {
  rawMaterialCost: number;
  nakedCostMin: number;
  nakedCostMax: number;
  totalFloorMin: number;
  light: TrafficLight;
  verdictLabel: string;
  verdictDetail: string;
  beltMatchNote: string;
}

export interface AuditReport {
  meta: {
    reportId: string;
    auditedAt: string;
    brandAndModel: string;
    category: CategoryId;
    shipFrom: string;
    actualPaidPrice: number;
    coreSpecLabel: string;
    companyName: string;
  };
  verdict: {
    light: TrafficLight;
    headline: string;
    summary: string;
    confidence: 'high' | 'medium' | 'low';
    dataGaps: string[];
  };
  companyProfile: {
    legalEntity: string;
    registrationStatus: string;
    establishedDate: string;
    registeredCapital: string;
    businessScope: string;
    shellAndVestRisk: string;
    sourceNote: string;
  };
  costBreakdown: {
    industryBelt: string;
    rawMaterialUnitPrice: string;
    nakedCostMin: number;
    nakedCostMax: number;
    fulfillmentAndPlatformCost: number;
    items: Array<{
      name: string;
      min: number;
      max: number;
      basis: string;
    }>;
    priceComparisonNote: string;
  };
  regulatoryHazards: Array<{
    severity: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    evidence: string;
  }>;
  physicalChecklist: Array<{
    step: string;
    method: string;
    passCriteria: string;
    failSignal: string;
  }>;
}
