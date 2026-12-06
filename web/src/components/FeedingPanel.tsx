import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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
  onGenerateAndGoResult: () => void;
}

export const FeedingPanel: React.FC<FeedingPanelProps> = ({
  form,
  images,
  onFormChange,
  onCategoryChange,
  onImagesChange,
  onResetDemo,
  onClearAll,
  onGenerateAndGoResult,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrSummary, setOcrSummary] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  const gaps = detectInputGaps(form);
  const gapFields = new Set(gaps.map((g) => g.field));

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = 3 - images.length;
    if (remaining <= 0) return;

    const accepted = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remaining);

    const added: UploadedImage[] = accepted.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      sizeKB: Math.max(1, Math.round(file.size / 1024)),
    }));

    if (added.length > 0) {
      onImagesChange([...images, ...added]);
      setOcrError(null);
    }
  };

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
    <section className="panel page-panel">
      <div className="panel-header">
        <div>
          <h1 className="page-h1">极简喂料与智能识图主页</h1>
          <p className="panel-subtitle">
            上传商品价格页 / 水洗标 / 营业执照截图，一键识别提取到右侧各栏目，完成缺口核验后生成审计结果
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

      {/* 截图喂料与识别区 + 右侧结构化表单 */}
      <div className="feeding-grid feeding-grid-home">
        <div className="dropzone-col">
          <div
            className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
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
            <ImagePlus size={26} className="dropzone-icon" />
            <div className="dropzone-title">
              拖拽或点击上传截图（{images.length}/3 张）
            </div>
            <div className="dropzone-hint">
              支持价格页 / 参数水洗标 / 店铺营业执照（纯本地识别，不上传服务器）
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

          {/* 一键识图提取按钮 */}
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
              {showRawText && (
                <pre className="ocr-raw-pre">{ocrRawText}</pre>
              )}
            </div>
          )}
        </div>

        {/* 右侧结构化表单 */}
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

          {/* 缺口拦截与 10 秒补全指引 */}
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
              关键喂料字段已齐备，可立即生成识别与审计结果，或复制指令交由 Agent 联网穿透。
            </div>
          )}

          <div className="home-cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onGenerateAndGoResult}
            >
              生成审计结果并跳转至第二页 <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
