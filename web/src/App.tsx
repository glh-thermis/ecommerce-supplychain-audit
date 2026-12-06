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
import {
  runLiveAuditStream,
  type AuditStageEvent,
  type LiveAuditResultMeta,
} from './utils/liveAuditClient';
import { buildAgentAuditPrompt } from './utils/promptBuilder';

type SidebarPage = 'home' | 'calculator';

export function App() {
  const [activePage, setActivePage] = useState<SidebarPage>('home');
  const [form, setForm] = useState<AuditInputForm>(DEMO_INPUT_FORM);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [report, setReport] = useState<AuditReport>(DEMO_AUDIT_REPORT);
  const [showReport, setShowReport] = useState<boolean>(true);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [auditStage, setAuditStage] = useState<AuditStageEvent | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [liveMeta, setLiveMeta] = useState<LiveAuditResultMeta | null>(null);
  const mainViewportRef = useRef<HTMLElement>(null);
  const auditAbortRef = useRef<AbortController | null>(null);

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
    auditAbortRef.current?.abort();
    setIsAuditing(false);
    setAuditStage(null);
    setAuditError(null);
    setLiveMeta(null);
    setForm(DEMO_INPUT_FORM);
    setReport(DEMO_AUDIT_REPORT);
    setShowReport(true);
  };

  const handleClearAll = () => {
    auditAbortRef.current?.abort();
    setIsAuditing(false);
    setAuditStage(null);
    setAuditError(null);
    setLiveMeta(null);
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

  const scrollToReport = () => {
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

  const handleGenerateQuickReport = () => {
    const nextReport = buildQuickReportFromForm(form, costResult);
    setReport(nextReport);
    setLiveMeta(null);
    setAuditError(null);
    setShowReport(true);
    scrollToReport();
  };

  const handleCancelAudit = () => {
    auditAbortRef.current?.abort();
    auditAbortRef.current = null;
    setIsAuditing(false);
  };

  const handleRunLiveAudit = async () => {
    auditAbortRef.current?.abort();
    const controller = new AbortController();
    auditAbortRef.current = controller;

    setShowReport(true);
    setIsAuditing(true);
    setAuditError(null);
    setLiveMeta(null);
    setAuditStage({
      step: 1,
      total: 4,
      percent: 10,
      message: '正在连接本地审计后端并读取项目防幻觉规范…',
    });
    scrollToReport();

    await runLiveAuditStream(
      form,
      costResult,
      {
        onStage: (stage) => {
          setAuditStage(stage);
        },
        onResult: (nextReport, meta) => {
          setReport(nextReport);
          setLiveMeta(meta);
          setIsAuditing(false);
          setAuditStage(null);
        },
        onError: (msg) => {
          setAuditError(msg);
          setIsAuditing(false);
          setAuditStage(null);
        },
      },
      controller.signal
    );

    if (auditAbortRef.current === controller) {
      auditAbortRef.current = null;
    }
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
                  onRunLiveAudit={handleRunLiveAudit}
                  onGenerateQuickReport={handleGenerateQuickReport}
                  isAuditing={isAuditing}
                />

                {showReport && (
                  <ReportPanel
                    agentPrompt={agentPrompt}
                    report={report}
                    onReportLoaded={(next) => {
                      setReport(next);
                      setLiveMeta(null);
                      setAuditError(null);
                    }}
                    isAuditing={isAuditing}
                    auditStage={auditStage}
                    auditError={auditError}
                    liveMeta={liveMeta}
                    onRunLiveAudit={handleRunLiveAudit}
                    onCancelAudit={handleCancelAudit}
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
