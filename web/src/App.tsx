import { useMemo, useState } from 'react';
import { FileCheck2, ScanSearch } from 'lucide-react';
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

export function App() {
  const [form, setForm] = useState<AuditInputForm>(DEMO_INPUT_FORM);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [report, setReport] = useState<AuditReport>(DEMO_AUDIT_REPORT);
  const [activeNav, setActiveNav] = useState<'feeding' | 'report'>('feeding');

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

  const scrollToSection = (target: 'feeding' | 'report') => {
    setActiveNav(target);
    const el = document.getElementById(
      target === 'feeding' ? 'section-feeding' : 'section-report'
    );
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGenerateReport = () => {
    const nextReport = buildQuickReportFromForm(form, costResult);
    setReport(nextReport);
    scrollToSection('report');
  };

  return (
    <div className="app-shell">
      {/* 顶部栏：白底黑字宋体 + 绿色盾牌里面打钩 */}
      <header className="topbar">
        <div className="topbar-brand">
          <svg
            className="shield-check-svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 2L4 5.5V11.5C4 16.8 7.4 21.6 12 23C16.6 21.6 20 16.8 20 11.5V5.5L12 2Z"
              fill="#16A34A"
            />
            <path
              d="M8.5 12.2L10.8 14.5L15.8 9.5"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="topbar-title">电商单品供应链与成本穿透审计工作台</span>
        </div>
      </header>

      {/* 参考轻抖工作台：左侧固定侧边栏（含成本底线计算器） + 右侧主内容区 */}
      <div className="layout-shell">
        <aside className="sidebar">
          <div className="sidebar-group">
            <div className="sidebar-group-label">工作台导航</div>
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'feeding' ? 'sidebar-nav-active' : ''}`}
              onClick={() => scrollToSection('feeding')}
            >
              <ScanSearch size={16} />
              <span>识图喂料主页</span>
            </button>
            <button
              type="button"
              className={`sidebar-nav-item ${activeNav === 'report' ? 'sidebar-nav-active' : ''}`}
              onClick={() => scrollToSection('report')}
            >
              <FileCheck2 size={16} />
              <span>审查报告结果</span>
              <span className={`tab-dot dot-${report.verdict.light}`} />
            </button>
          </div>

          <div className="sidebar-divider" />

          {/* 集成到侧边栏的产业带成本底线实时计算器 */}
          <CostCalculator
            form={form}
            costResult={costResult}
            onFormChange={setForm}
          />
        </aside>

        <main className="main-content">
          <FeedingPanel
            form={form}
            images={images}
            onFormChange={setForm}
            onCategoryChange={handleCategoryChange}
            onImagesChange={setImages}
            onResetDemo={handleResetDemo}
            onClearAll={handleClearAll}
            onGenerateReport={handleGenerateReport}
          />

          <ReportPanel
            agentPrompt={agentPrompt}
            report={report}
            onReportLoaded={setReport}
          />
        </main>
      </div>
    </div>
  );
}

export default App;
