import { useMemo, useState } from 'react';
import {
  Calculator,
  FileCheck2,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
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
import { buildQuickReportFromForm } from './utils/imageExtractor';
import { buildAgentAuditPrompt } from './utils/promptBuilder';

type WorkspaceTab = 'home' | 'result' | 'calculator';

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('home');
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

  const handleGenerateAndGoResult = () => {
    const nextReport = buildQuickReportFromForm(form, costResult);
    setReport(nextReport);
    setActiveTab('result');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <ShieldCheck size={22} className="brand-icon" />
          <div>
            <div className="topbar-title">电商单品供应链与成本穿透审计工作台</div>
            <p>网页端识图喂料 ↔ Agent 联网穿透 ↔ 红绿灯报告与成本底线测算</p>
          </div>
        </div>
        <div className="topbar-badge">
          当前单品：<strong>{form.brandAndModel || '待喂料'}</strong>
        </div>
      </header>

      {/* 类似浏览器的上方标签栏，可随时切换三个页面 */}
      <nav className="browser-tabs-bar" aria-label="工作台页面标签栏">
        <div className="browser-tabs-inner">
          <button
            type="button"
            className={`browser-tab ${activeTab === 'home' ? 'browser-tab-active' : ''}`}
            onClick={() => setActiveTab('home')}
          >
            <ScanSearch size={15} />
            <span>主页 · 极简喂料与识图</span>
          </button>

          <button
            type="button"
            className={`browser-tab ${activeTab === 'result' ? 'browser-tab-active' : ''}`}
            onClick={() => setActiveTab('result')}
          >
            <FileCheck2 size={15} />
            <span>审计报告结果</span>
            <span className={`tab-dot dot-${report.verdict.light}`} />
          </button>

          <button
            type="button"
            className={`browser-tab ${activeTab === 'calculator' ? 'browser-tab-active' : ''}`}
            onClick={() => setActiveTab('calculator')}
          >
            <Calculator size={15} />
            <span>产业带成本底线计算器</span>
            <span className={`tab-dot dot-${costResult.light}`} />
          </button>
        </div>
      </nav>

      <main className="workspace-page">
        {activeTab === 'home' && (
          <FeedingPanel
            form={form}
            images={images}
            onFormChange={setForm}
            onCategoryChange={handleCategoryChange}
            onImagesChange={setImages}
            onResetDemo={handleResetDemo}
            onClearAll={handleClearAll}
            onGenerateAndGoResult={handleGenerateAndGoResult}
          />
        )}

        {activeTab === 'result' && (
          <ReportPanel
            agentPrompt={agentPrompt}
            report={report}
            onReportLoaded={setReport}
            onBackHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'calculator' && (
          <CostCalculator
            form={form}
            costResult={costResult}
            onFormChange={setForm}
          />
        )}
      </main>
    </div>
  );
}

export default App;
