import { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { CostCalculator } from './components/CostCalculator';
import { FeedingPanel } from './components/FeedingPanel';
import { ReportPanel } from './components/ReportPanel';
import {
  CATEGORY_FORMULAS,
  calculateCostVerdict,
} from './data/categoryFormulas';
import { DEMO_AUDIT_REPORT, DEMO_INPUT_FORM } from './data/demoReport';
import type {
  AuditInputForm,
  AuditReport,
  CategoryId,
  UploadedImage,
} from './types/audit';
import { buildAgentAuditPrompt } from './utils/promptBuilder';

export function App() {
  const [form, setForm] = useState<AuditInputForm>(DEMO_INPUT_FORM);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [report, setReport] = useState<AuditReport>(DEMO_AUDIT_REPORT);

  const handleCategoryChange = (category: CategoryId) => {
    const formula = CATEGORY_FORMULAS[category];
    setForm((prev) => ({
      ...prev,
      category,
      specQuantity: formula.defaultQuantity,
      rawUnitPrice: formula.defaultUnitPrice,
    }));
  };

  const handleResetDemo = () => {
    setForm(DEMO_INPUT_FORM);
    setReport(DEMO_AUDIT_REPORT);
  };

  const handleClearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setImages([]);
    setForm({
      brandAndModel: '',
      shipFrom: '',
      actualPaidPrice: '',
      category: form.category,
      coreSpecText: '',
      specQuantity: CATEGORY_FORMULAS[form.category].defaultQuantity,
      rawUnitPrice: CATEGORY_FORMULAS[form.category].defaultUnitPrice,
      companyName: '',
    });
  };

  const costResult = useMemo(
    () =>
      calculateCostVerdict(
        form.category,
        typeof form.specQuantity === 'number' ? form.specQuantity : 0,
        typeof form.rawUnitPrice === 'number' ? form.rawUnitPrice : 0,
        form.actualPaidPrice,
        form.shipFrom
      ),
    [form]
  );

  const agentPrompt = useMemo(
    () => buildAgentAuditPrompt(form, costResult, images.length),
    [form, costResult, images.length]
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <ShieldCheck size={22} className="brand-icon" />
          <div>
            <h1>电商单品供应链与成本穿透审计工作台</h1>
            <p>网页端喂料与成本底线测算 ↔ Agent 联网穿透 ↔ 红绿灯报告渲染</p>
          </div>
        </div>
        <div className="topbar-badge">
          默认演示：<strong>{DEMO_INPUT_FORM.brandAndModel}</strong>
        </div>
      </header>

      <main className="workspace-grid">
        <div className="col-left">
          <FeedingPanel
            form={form}
            images={images}
            onFormChange={setForm}
            onCategoryChange={handleCategoryChange}
            onImagesChange={setImages}
            onResetDemo={handleResetDemo}
            onClearAll={handleClearAll}
          />
          <CostCalculator
            form={form}
            costResult={costResult}
            onFormChange={setForm}
          />
        </div>

        <div className="col-right">
          <ReportPanel
            agentPrompt={agentPrompt}
            report={report}
            onReportLoaded={setReport}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
