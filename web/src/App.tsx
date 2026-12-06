import { useMemo, useRef, useState } from 'react';
import { Calculator, ScanSearch } from 'lucide-react';
import { CostCalculator } from './components/CostCalculator';
import { FeedingPanel } from './components/FeedingPanel';
import { ReportPanel } from './components/ReportPanel';
import { TopBanner } from './components/TopBanner';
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

type SidebarPage = 'home' | 'calculator';

export function App() {
  const [activePage, setActivePage] = useState<SidebarPage>('home');
  const [form, setForm] = useState<AuditInputForm>(DEMO_INPUT_FORM);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [report, setReport] = useState<AuditReport>(DEMO_AUDIT_REPORT);
  const [showReport, setShowReport] = useState<boolean>(true);
  const mainViewportRef = useRef<HTMLElement>(null);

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
    setShowReport(true);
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
    setShowReport(false);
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

  const handleSwitchPage = (page: SidebarPage) => {
    setActivePage(page);
    mainViewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGenerateReport = () => {
    const nextReport = buildQuickReportFromForm(form, costResult);
    setReport(nextReport);
    setShowReport(true);
    requestAnimationFrame(() => {
      const reportEl = document.getElementById('section-report');
      if (reportEl && mainViewportRef.current) {
        const containerTop = mainViewportRef.current.getBoundingClientRect().top;
        const targetTop = reportEl.getBoundingClientRect().top;
        mainViewportRef.current.scrollBy({
          top: targetTop - containerTop - 16,
          behavior: 'smooth',
        });
      }
    });
  };

  return (
    <div className="app-shell">
      {/* 独立顶部横幅模块：在 DOM 与滚动容器层面与下方页面完全隔离 */}
      <TopBanner />

      {/* 下方独立工作区容器：左侧导航栏与右侧视口各自独立滚动 */}
      <div className="workspace-body">
        <aside className="sidebar" aria-label="工作台侧边栏">
          <div className="sidebar-group">
            <div className="sidebar-group-label">工作台栏目</div>

            <button
              type="button"
              className={`sidebar-nav-item ${activePage === 'home' ? 'sidebar-nav-active' : ''}`}
              onClick={() => handleSwitchPage('home')}
            >
              <ScanSearch size={16} />
              <span>识图喂料主页</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activePage === 'calculator' ? 'sidebar-nav-active' : ''}`}
              onClick={() => handleSwitchPage('calculator')}
            >
              <Calculator size={16} />
              <span>成本底线计算器</span>
              <span className={`tab-dot dot-${costResult.light}`} />
            </button>
          </div>
        </aside>

        <main ref={mainViewportRef} className="main-viewport">
          <div className="main-content">
            {activePage === 'home' ? (
              <>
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

                {showReport && (
                  <ReportPanel
                    agentPrompt={agentPrompt}
                    report={report}
                    onReportLoaded={setReport}
                  />
                )}
              </>
            ) : (
              <CostCalculator
                form={form}
                costResult={costResult}
                onFormChange={setForm}
                onCategoryChange={handleCategoryChange}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
