import React from 'react';
import { Calculator, Factory, ShieldAlert } from 'lucide-react';
import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  CategoryId,
  CostCalculationResult,
} from '../types/audit';

interface CostCalculatorProps {
  form: AuditInputForm;
  costResult: CostCalculationResult;
  onFormChange: (next: AuditInputForm) => void;
  onCategoryChange: (category: CategoryId) => void;
}

export const CostCalculator: React.FC<CostCalculatorProps> = ({
  form,
  costResult,
  onFormChange,
  onCategoryChange,
}) => {
  const formula = CATEGORY_FORMULAS[form.category];

  return (
    <section className="panel page-panel">
      <div className="panel-header">
        <div>
          <h1 className="page-h1">产业带成本底线实时计算器</h1>
          <p className="panel-subtitle">
            公式口径源自 <code>references/category_formulas.md</code>（SSOT），与主页表单实时联动
          </p>
        </div>
        <span className="belt-tag">
          <Factory size={14} /> {formula.name}
        </span>
      </div>

      <div className="calc-inputs-3">
        <label className="field">
          <span>所属品类（切换公式）</span>
          <select
            value={form.category}
            onChange={(e) => onCategoryChange(e.target.value as CategoryId)}
          >
            {Object.values(CATEGORY_FORMULAS).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </label>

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

      <div className="calc-hint">
        <Calculator size={14} /> 行情参考：{formula.unitPriceHint}；工艺辅料固定项：
        {formula.craftDescription}
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">核心原料成本</div>
          <div className="kpi-value">¥{costResult.rawMaterialCost}</div>
          <div className="kpi-sub">
            {form.specQuantity || 0}
            {formula.quantityUnit} × {form.rawUnitPrice || 0}
            {formula.unitPriceUnit}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">真货出厂裸成本区间</div>
          <div className="kpi-value">
            ¥{costResult.nakedCostMin} ~ ¥{costResult.nakedCostMax}
          </div>
          <div className="kpi-sub">不含快递、退货损耗与平台扣点</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">最低履约保本线</div>
          <div className="kpi-value">¥{costResult.totalFloorMin}</div>
          <div className="kpi-sub">
            含基础履约与扣点基准 ¥{formula.fulfillmentBaseline}
          </div>
        </div>
      </div>

      <div className={`verdict-banner verdict-${costResult.light}`}>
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

      <div className="hazard-box">
        <div className="hazard-box-title">
          <ShieldAlert size={18} />
          <span>
            本品类常见<strong className="hazard-heiti">暗雷</strong>：
          </span>
        </div>
        <div className="hazard-chips">
          {formula.commonHazards.map((h) => (
            <span key={h} className="chip chip-lg">
              {h}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
