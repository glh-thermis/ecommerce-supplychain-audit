import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanText,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  CategoryId,
  UploadedImage,
} from '../types/audit';
import { extractInfoFromImages } from '../utils/imageExtractor';
import { detectInputGaps } from '../utils/promptBuilder';

interface FeedingPanelProps {
  form: AuditInputForm;
  images: UploadedImage[];
  onFormChange: (next: AuditInputForm) => void;
  onCategoryChange: (category: CategoryId) => void;
  onImagesChange: (next: UploadedImage[]) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
  onRunLiveAudit: () => void;
  onGenerateQuickReport: () => void;
  isAuditing: boolean;
}

export const FeedingPanel: React.FC<FeedingPanelProps> = ({
  form,
  images,
  onFormChange,
  onCategoryChange,
  onImagesChange,
  onResetDemo,
  onClearAll,
  onRunLiveAudit,
  onGenerateQuickReport,
  isAuditing,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPasteReady, setIsPasteReady] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrSummary, setOcrSummary] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  const gaps = detectInputGaps(form);
  const gapFields = new Set(gaps.map((g) => g.field));

  const appendImageFiles = useCallback(
    (fileList: File[]) => {
      if (fileList.length === 0) return;
      const remaining = 3 - images.length;
      if (remaining <= 0) {
        setOcrError('最多支持上传 3 张截图，请先移除已有截图后再添加');
        return;
      }

      const accepted = fileList
        .filter((f) => f.type.startsWith('image/'))
        .slice(0, remaining);

      const added: UploadedImage[] = accepted.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        name:
          file.name && file.name !== 'image.png'
            ? file.name
            : `剪贴板截图_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.png`,
        previewUrl: URL.createObjectURL(file),
        sizeKB: Math.max(1, Math.round(file.size / 1024)),
      }));

      if (added.length > 0) {
        onImagesChange([...images, ...added]);
        setOcrError(null);
      }
    },
    [images, onImagesChange]
  );

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    appendImageFiles(Array.from(files));
  };

  useEffect(() => {
    if (!isPasteReady) return;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const pastedImages: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedImages.push(file);
        }
      }

      if (pastedImages.length > 0) {
        e.preventDefault();
        appendImageFiles(pastedImages);
        setPasteNotice(`已通过 Ctrl+V 粘贴 ${pastedImages.length} 张截图`);
        setTimeout(() => setPasteNotice(null), 2200);
      }
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [isPasteReady, appendImageFiles]);

  const removeImage = (id: string) => {
    const target = images.find((img) => img.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onImagesChange(images.filter((img) => img.id !== id));
  };

  const handleRecognizeImages = async () => {
    if (images.length === 0) {
      setOcrError('请先拖拽或上传至少 1 张商品/营业执照截图');
      return;
    }
    setIsRecognizing(true);
    setOcrError(null);
    setOcrSummary(null);
    setOcrProgress(5);
    setOcrStatus('准备识别...');

    try {
      const result = await extractInfoFromImages(images, (pct, msg) => {
        setOcrProgress(pct);
        setOcrStatus(msg);
      });

      setOcrRawText(result.rawText);

      if (result.matchedLabels.length > 0) {
        onFormChange({
          ...form,
          ...result.extractedFields,
        });
        setOcrSummary(
          `已自动识别并回填 ${result.matchedLabels.length} 个栏目：${result.matchedLabels.join('、')}`
        );
      } else {
        setOcrSummary(
          '已完成图片文字识别，但未自动匹配到标准字段，可展开识别原文手动核对或补充。'
        );
        setShowRawText(true);
      }
    } catch (err) {
      setOcrError(
        `图片识别失败：${err instanceof Error ? err.message : '请检查图片清晰度或网络连接'}`
      );
    } finally {
      setIsRecognizing(false);
    }
  };

  return (
    <section id="section-feeding" className="panel page-panel">
      <div className="panel-header">
        <div>
          <h1 className="page-h1">极简喂料与智能识图主页</h1>
          <p className="panel-subtitle">
            网页端识图喂料 ↔ Agent 联网穿透 ↔ 红绿灯报告与成本底线测算
          </p>
        </div>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onResetDemo}
            title="恢复 独等/UCUB GT309 示例数据"
          >
            <RotateCcw size={14} /> 载入示例
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onClearAll();
              setOcrSummary(null);
              setOcrRawText(null);
              setOcrError(null);
            }}
          >
            清空表单
          </button>
        </div>
      </div>

      <div className="feeding-grid">
        <div className="dropzone-col">
          <div className="upload-split-box">
            {/* 上半部分（占 2/3）：拖拽或点击上传 */}
            <div
              className={`dropzone-top ${isDragging ? 'dropzone-active' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <ImagePlus size={32} className="dropzone-icon" />
              <div className="dropzone-title">
                拖拽或点击上传截图（{images.length}/3 张）
              </div>
              <div className="dropzone-hint">
                价格页 / 参数水洗标 / 营业执照（纯本地识别）
              </div>
            </div>

            {/* 下半部分（占 1/3，顶部虚线分割）：鼠标悬停直接 Ctrl+V 粘贴截图 */}
            <div
              className={`paste-zone ${isPasteReady ? 'paste-zone-active' : ''}`}
              tabIndex={0}
              onMouseEnter={() => setIsPasteReady(true)}
              onMouseLeave={() => setIsPasteReady(false)}
              onFocus={() => setIsPasteReady(true)}
              onBlur={() => setIsPasteReady(false)}
              title="将鼠标移至此区域后直接按 Ctrl+V 即可粘贴剪贴板截图"
            >
              <ClipboardPaste size={22} className="paste-zone-icon" />
              <div className="paste-zone-title">
                鼠标置于此处后 Ctrl+V 上传截图
              </div>
              {pasteNotice && (
                <div className="paste-zone-notice">{pasteNotice}</div>
              )}
            </div>
          </div>

          {images.length > 0 && (
            <div className="thumb-list">
              {images.map((img) => (
                <div key={img.id} className="thumb-card">
                  <img src={img.previewUrl} alt={img.name} />
                  <div className="thumb-meta">
                    <span className="thumb-name" title={img.name}>
                      {img.name}
                    </span>
                    <span className="thumb-size">{img.sizeKB} KB</span>
                  </div>
                  <button
                    type="button"
                    className="thumb-remove"
                    onClick={() => removeImage(img.id)}
                    aria-label="移除截图"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary ocr-trigger-btn"
            disabled={isRecognizing || images.length === 0}
            onClick={handleRecognizeImages}
          >
            {isRecognizing ? (
              <>
                <Loader2 size={15} className="spin" /> 正在识图提取（{ocrProgress}%）
              </>
            ) : (
              <>
                <ScanText size={15} /> 识别图片并提取到右侧栏目
              </>
            )}
          </button>

          {isRecognizing && (
            <div className="ocr-progress-wrap">
              <div className="ocr-progress-bar">
                <div
                  className="ocr-progress-fill"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
              <div className="ocr-progress-text">{ocrStatus}</div>
            </div>
          )}

          {ocrSummary && (
            <div className="ocr-summary">
              <Sparkles size={14} />
              <span>{ocrSummary}</span>
            </div>
          )}

          {ocrError && <div className="import-error">{ocrError}</div>}

          {ocrRawText && (
            <div className="ocr-raw-wrap">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowRawText((v) => !v)}
              >
                {showRawText ? '收起 OCR 识别原文' : '查看 OCR 识别原文'}
              </button>
              {showRawText && <pre className="ocr-raw-pre">{ocrRawText}</pre>}
            </div>
          )}
        </div>

        <div className="form-col">
          <div className="form-row-2">
            <label
              className={`field ${gapFields.has('brandAndModel') ? 'field-gap' : ''}`}
            >
              <span>
                品牌 / 款号 <em>*</em>
              </span>
              <input
                type="text"
                value={form.brandAndModel}
                placeholder="如：独等 / UCUB【GT309】"
                onChange={(e) =>
                  onFormChange({ ...form, brandAndModel: e.target.value })
                }
              />
            </label>

            <label className="field">
              <span>所属品类</span>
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
          </div>

          <div className="form-row-2">
            <label
              className={`field ${gapFields.has('shipFrom') ? 'field-gap' : ''}`}
            >
              <span>
                发货地 <em>*</em>
              </span>
              <input
                type="text"
                value={form.shipFrom}
                placeholder="如：浙江嘉兴平湖"
                onChange={(e) =>
                  onFormChange({ ...form, shipFrom: e.target.value })
                }
              />
            </label>

            <label
              className={`field ${gapFields.has('actualPaidPrice') ? 'field-gap' : ''}`}
            >
              <span>
                实付到手价（元） <em>*</em>
              </span>
              <input
                type="number"
                min={0}
                step="1"
                value={form.actualPaidPrice}
                placeholder="如：169"
                onChange={(e) => {
                  const val = e.target.value;
                  onFormChange({
                    ...form,
                    actualPaidPrice: val === '' ? '' : Number(val),
                  });
                }}
              />
            </label>
          </div>

          <label
            className={`field ${gapFields.has('coreSpecText') ? 'field-gap' : ''}`}
          >
            <span>
              充绒克重 / 核心参数 <em>*</em>
            </span>
            <input
              type="text"
              value={form.coreSpecText}
              placeholder="如：90%白鸭绒 / 充绒量 180g / 防钻绒面料"
              onChange={(e) =>
                onFormChange({ ...form, coreSpecText: e.target.value })
              }
            />
          </label>

          <label
            className={`field ${gapFields.has('companyName') ? 'field-gap' : ''}`}
          >
            <span>
              营业执照企业全称 <em>*</em>
            </span>
            <input
              type="text"
              value={form.companyName}
              placeholder="如：平湖市某某服饰有限公司"
              onChange={(e) =>
                onFormChange({ ...form, companyName: e.target.value })
              }
            />
          </label>

          {gaps.length > 0 ? (
            <div className="gap-alert">
              <div className="gap-alert-title">
                <AlertTriangle size={16} />
                检测到 {gaps.length} 项关键核查缺口（建议补全后再生成结果）
              </div>
              <ul>
                {gaps.map((g) => (
                  <li key={g.field}>
                    <strong>{g.label}：</strong>
                    {g.tip}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="gap-ok">
              <CheckCircle2 size={16} />
              关键喂料字段已齐备，可生成下方审查报告结果，或复制指令交由 Agent 联网穿透。
            </div>
          )}

          <div className="home-cta-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onGenerateQuickReport}
              disabled={isAuditing}
            >
              本地公式极速初算 <ArrowDown size={15} />
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRunLiveAudit}
              disabled={isAuditing}
            >
              {isAuditing ? (
                <>
                  <Loader2 size={15} className="spin" />
                  DeepSeek 实时穿透中…
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  DeepSeek 实时穿透审计
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
