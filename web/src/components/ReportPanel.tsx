import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileJson,
  FileUp,
  Loader2,
  ReceiptText,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DEMO_AUDIT_REPORT } from '../data/demoReport';
import type { AuditReport } from '../types/audit';
import type {
  AuditStageEvent,
  LiveAuditResultMeta,
} from '../utils/liveAuditClient';
import { parseAuditReportInput } from '../utils/promptBuilder';

interface ReportPanelProps {
  agentPrompt: string;
  report: AuditReport;
  onReportLoaded: (next: AuditReport) => void;
  isAuditing: boolean;
  auditStage: AuditStageEvent | null;
  auditError: string | null;
  liveMeta: LiveAuditResultMeta | null;
  onCancelAudit: () => void;
}

const EMPHASIS_PATTERN =
  /(¥\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:元\/g|元\/kg|元\/米|元\/组|元|g|kg|%)|低于物理成本线|跌破|倒挂|高危预警)/g;

function renderEmphasizedText(text: string): React.ReactNode {
  const parts = text.split(EMPHASIS_PATTERN);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <strong key={idx} className="metric-emphasis">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const ReportPanel: React.FC<ReportPanelProps> = ({
  agentPrompt,
  report,
  onReportLoaded,
  isAuditing,
  auditStage,
  auditError,
  liveMeta,
  onCancelAudit,
}) => {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [showImportBox, setShowImportBox] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(agentPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setShowImportBox(true);
    }
  };

  const handleParseText = () => {
    const { report: parsed, error } = parseAuditReportInput(importText);
    if (error || !parsed) {
      setImportError(error ?? '解析失败');
      return;
    }
    setImportError(null);
    onReportLoaded(parsed);
    setShowImportBox(false);
    setImportText('');
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const { report: parsed, error } = parseAuditReportInput(content);
      if (error || !parsed) {
        setImportError(error ?? '文件解析失败');
        setShowImportBox(true);
        return;
      }
      setImportError(null);
      onReportLoaded(parsed);
      setShowImportBox(false);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.meta.reportId || 'audit-report'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="section-report" className="panel page-panel report-panel">
      <div className="panel-header">
        <div>
          <h2 className="section-h2">审查报告结果</h2>
          <p className="panel-subtitle">
            展示识别与初筛结果，支持一键复制 Agent 排查指令并导入联网穿透报告
          </p>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleCopyPrompt}
          >
            {copiedPrompt ? <Check size={14} /> : <Copy size={14} />}
            {copiedPrompt ? '已复制排查指令' : '一键复制 Agent 排查指令'}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowImportBox((v) => !v)}
          >
            <FileJson size={14} /> 导入/粘贴报告
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={14} /> 读入文件
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.md,.txt"
            hidden
            onChange={(e) => {
              handleFileUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {showImportBox && (
        <div className="import-box">
          <div className="import-box-head">
            <span>粘贴 Agent 返回的 JSON（或含 ```json 代码块的 Markdown）</span>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onReportLoaded(DEMO_AUDIT_REPORT)}
              >
                恢复 UCUB GT309 演示报告
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleExportJson}
              >
                导出当前报告 JSON
              </button>
            </div>
          </div>
          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"meta": ..., "verdict": ..., "companyProfile": ..., "costBreakdown": ...}'
          />
          {importError && <div className="import-error">{importError}</div>}
          <div className="import-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleParseText}
            >
              解析并渲染报告
            </button>
          </div>
        </div>
      )}

      {isAuditing && (
        <div className="live-progress-card">
          <div className="live-progress-head">
            <div className="live-progress-title">
              <Loader2 size={16} className="spin" />
              <span>
                DeepSeek 实时穿透审计进行中（步骤 {auditStage?.step ?? 1}/
                {auditStage?.total ?? 4}）
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onCancelAudit}
            >
              <X size={14} /> 取消
            </button>
          </div>
          <div className="live-progress-track">
            <div
              className="live-progress-fill"
              style={{ width: `${auditStage?.percent ?? 12}%` }}
            />
          </div>
          <div className="live-progress-msg">
            {auditStage?.message || '正在连接本地审计后端…'}
          </div>
        </div>
      )}

      {auditError && !isAuditing && (
        <div className="live-error-banner">
          <AlertCircle size={16} />
          <div>
            <strong>实时审计未能完成：</strong>
            <span>{auditError}</span>
          </div>
        </div>
      )}

      {liveMeta && !isAuditing && !auditError && (
        <div className="live-done-banner">
          <CheckCircle2 size={16} />
          <div>
            <span>
              <strong>DeepSeek（{liveMeta.model}）实时穿透完成</strong> · 耗时{' '}
              {(liveMeta.elapsedMs / 1000).toFixed(1)}s
              {liveMeta.companyVerification?.status === 'verified' &&
                ' · 工商 API 已直连核验'}
              {liveMeta.companyVerification?.status === 'cached' &&
                ' · 工商已核验（缓存命中，0 扣费）'}
              {liveMeta.savedFile ? (
                <>
                  {' '}
                  · 已自动归档至 <code>{liveMeta.savedFile}</code>
                </>
              ) : null}
            </span>
            {liveMeta.searchProvider === 'none' && (
              <span className="live-done-hint">
                （当前未配博查/Tavily 搜索 Key，实时工商与抽检通报已按规则标注为待核实缺口）
              </span>
            )}
            {liveMeta.searchWarnings.length > 0 && (
              <span className="live-done-warn">
                联网检索告警：{liveMeta.searchWarnings[0]}（请检查{' '}
                <code>server/.env.local</code> 中的搜索 Key）
              </span>
            )}
          </div>
        </div>
      )}

      {/* 红绿灯总评卡：中性底色，仅标红/强调关键数据 */}
      <div className={`verdict-hero verdict-hero-${report.verdict.light}`}>
        <div className="verdict-hero-top">
          <span className={`verdict-pill verdict-pill-${report.verdict.light}`}>
            {report.verdict.light === 'red'
              ? 'RED · 高危红灯'
              : report.verdict.light === 'yellow'
                ? 'YELLOW · 警惕黄灯'
                : 'GREEN · 安全绿灯'}
          </span>
          <span className="report-meta-tags">
            单品：{report.meta.brandAndModel} ｜ 编号：{report.meta.reportId} ｜
            置信度：{report.verdict.confidence} ｜ 审计日期：{report.meta.auditedAt}
          </span>
        </div>
        <h3>{renderEmphasizedText(report.verdict.headline)}</h3>
        <p>{renderEmphasizedText(report.verdict.summary)}</p>
        {report.verdict.dataGaps.length > 0 && (
          <div className="verdict-gaps">
            <strong>未核实缺口声明：</strong>
            <ul>
              {report.verdict.dataGaps.map((gap, idx) => (
                <li key={idx}>{gap}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 4 大模块：单列行排列（一行一个模块，内容紧凑无大片留白） */}
      <div className="modules-stack">
        <article className="module-card">
          <div className="module-title module-title-between">
            <span className="module-title-left">
              <Building2 size={16} /> 模块 1：工商与马甲档案
            </span>
            {liveMeta?.companyVerification?.status === 'verified' && (
              <span className="verify-badge verify-badge-ok">
                工商 API 已直连核验
              </span>
            )}
            {liveMeta?.companyVerification?.status === 'cached' && (
              <span className="verify-badge verify-badge-ok">
                工商已核验 · 缓存命中
              </span>
            )}
            {liveMeta?.companyVerification &&
              !['verified', 'cached', 'unconfigured'].includes(
                liveMeta.companyVerification.status
              ) && (
                <span
                  className={`verify-badge ${
                    liveMeta.companyVerification.status === 'error'
                      ? 'verify-badge-warn'
                      : 'verify-badge-muted'
                  }`}
                >
                  {liveMeta.companyVerification.status === 'skipped'
                    ? '占位名已跳过扣费'
                    : liveMeta.companyVerification.status === 'not_found'
                      ? '工商接口未命中'
                      : '工商接口异常'}
                </span>
              )}
          </div>
          <dl className="kv-list">
            <div>
              <dt>企业全称</dt>
              <dd>{report.companyProfile.legalEntity}</dd>
            </div>
            <div>
              <dt>登记状态</dt>
              <dd>{report.companyProfile.registrationStatus}</dd>
            </div>
            <div>
              <dt>成立/资本</dt>
              <dd>
                {report.companyProfile.establishedDate} /{' '}
                {report.companyProfile.registeredCapital}
              </dd>
            </div>
            <div>
              <dt>经营范围</dt>
              <dd>{report.companyProfile.businessScope}</dd>
            </div>
            <div>
              <dt>马甲风险</dt>
              <dd className="highlight-warn">
                {report.companyProfile.shellAndVestRisk}
              </dd>
            </div>
          </dl>
          <div className="module-foot">来源：{report.companyProfile.sourceNote}</div>
        </article>

        <article className="module-card">
          <div className="module-title">
            <ReceiptText size={16} /> 模块 2：成本明细穿透表
          </div>
          <div className="module-sub">
            产业带：{report.costBreakdown.industryBelt} ｜ 行情：
            {report.costBreakdown.rawMaterialUnitPrice}
          </div>
          <table className="cost-table">
            <thead>
              <tr>
                <th>成本项</th>
                <th>区间（元）</th>
                <th>测算依据</th>
              </tr>
            </thead>
            <tbody>
              {report.costBreakdown.items.map((item, idx) => (
                <tr key={idx}>
                  <td>{item.name}</td>
                  <td className="num">
                    ¥{item.min}~{item.max}
                  </td>
                  <td>{item.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="module-foot">
            {report.costBreakdown.priceComparisonNote}
          </div>
        </article>

        <article className="module-card">
          <div className="module-title">
            <ShieldAlert size={16} /> 模块 3：监管暗雷预警
          </div>
          <div className="hazard-list">
            {report.regulatoryHazards.map((hz, idx) => (
              <div key={idx} className={`hazard-item hazard-${hz.severity}`}>
                <div className="hazard-item-head">
                  <span className="severity-badge">{hz.severity.toUpperCase()}</span>
                  <strong>{hz.title}</strong>
                </div>
                <p>{hz.detail}</p>
                <div className="hazard-evidence">依据：{hz.evidence}</div>
              </div>
            ))}
          </div>
        </article>

        <article className="module-card">
          <div className="module-title">
            <ClipboardCheck size={16} /> 模块 4：到手物理自测清单
          </div>
          <div className="checklist">
            {report.physicalChecklist.map((chk, idx) => (
              <div key={idx} className="check-item">
                <div className="check-step">{chk.step}</div>
                <div className="check-method">方法：{chk.method}</div>
                <div className="check-pass">✓ 合格：{chk.passCriteria}</div>
                <div className="check-fail">✕ 翻车：{chk.failSignal}</div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
};
