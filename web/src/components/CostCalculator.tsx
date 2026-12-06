import React from 'react';
import { Calculator, Factory, ShieldAlert } from 'lucide-react';
import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  CostCalculationResult,
} from '../types/audit';

interface CostCalculatorProps {
  form: AuditInputForm;
  costResult: CostCalculationResult;
  onFormChange: (next: AuditInputForm) => void;
}

export const CostCalculator: React.FC<CostCalculatorProps> = ({
  form,
  costResult,
  onFormChange,
}) => {
  const formula = CATEGORY_FORMULAS[form.category];

  return (
    <div className="sidebar-calc">
      <div className="sidebar-calc-head">
        <div className="sidebar-calc-title">
          <Calculator size={15} />
          <span>产业带成本底线计算器</span>
        </div>
        <span className="belt-tag belt-tag-sm">
          <Factory size={12} /> {formula.name}
        </span>
      </div>

      <div className="sidebar-calc-inputs">
        <label className="field">
          <span>
            {formula.quantityLabel}（{formula.quantityUnit}）
          </span>
          <input
            type="number"
            min={0}
            step="any"
            value={form.specQuantity}
            onChange={(e) => {
              const v = e.target.value;
              onFormChange({
                ...form,
                specQuantity: v === '' ? '' : Number(v),
              });
            }}
          />
        </label>

        <label className="field">
          <span>
            {formula.unitPriceLabel}（{formula.unitPriceUnit}）
          </span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={form.rawUnitPrice}
            onChange={(e) => {
              const v = e.target.value;
              onFormChange({
                ...form,
                rawUnitPrice: v === '' ? '' : Number(v),
              });
            }}
          />
        </label>
      </div>

      <div className="sidebar-calc-hint">
        行情：{formula.unitPriceHint}；工艺固定项：{formula.craftDescription}
      </div>

      <div className="sidebar-kpi-list">
        <div className="sidebar-kpi-row">
          <span>核心原料成本</span>
          <strong>¥{costResult.rawMaterialCost}</strong>
        </div>
        <div className="sidebar-kpi-row">
          <span>真货出厂裸成本</span>
          <strong>
            ¥{costResult.nakedCostMin} ~ ¥{costResult.nakedCostMax}
          </strong>
        </div>
        <div className="sidebar-kpi-row">
          <span>最低履约保本线</span>
          <strong>¥{costResult.totalFloorMin}</strong>
        </div>
      </div>

      <div className={`verdict-banner verdict-banner-sm verdict-${costResult.light}`}>
        <div className="verdict-badge">
          {costResult.light === 'red'
            ? '红灯高危'
            : costResult.light === 'yellow'
              ? '黄灯预警'
              : '绿灯合理'}
        </div>
        <div className="verdict-content">
          <div className="verdict-title">{costResult.verdictLabel}</div>
          <div className="verdict-desc">{costResult.verdictDetail}</div>
          <div className="verdict-belt">{costResult.beltMatchNote}</div>
        </div>
      </div>

      <div className="sidebar-hazards">
        <div className="hazard-chips-label">
          <ShieldAlert size={13} /> 常见暗雷：
        </div>
        <div className="sidebar-hazard-tags">
          {formula.commonHazards.map((h) => (
            <span key={h} className="chip">
              {h}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
