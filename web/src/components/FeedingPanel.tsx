import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { CATEGORY_FORMULAS } from '../data/categoryFormulas';
import type {
  AuditInputForm,
  CategoryId,
  UploadedImage,
} from '../types/audit';
import { detectInputGaps } from '../utils/promptBuilder';

interface FeedingPanelProps {
  form: AuditInputForm;
  images: UploadedImage[];
  onFormChange: (next: AuditInputForm) => void;
  onCategoryChange: (category: CategoryId) => void;
  onImagesChange: (next: UploadedImage[]) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
}

export const FeedingPanel: React.FC<FeedingPanelProps> = ({
  form,
  images,
  onFormChange,
  onCategoryChange,
  onImagesChange,
  onResetDemo,
  onClearAll,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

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
    }
  };

  const removeImage = (id: string) => {
    const target = images.find((img) => img.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onImagesChange(images.filter((img) => img.id !== id));
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>1. 极简喂料与缺口拦截区</h2>
          <p className="panel-subtitle">
            本地拖拽商品截图 + 结构化关键参数，自动拦截缺失项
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
            onClick={onClearAll}
          >
            清空表单
          </button>
        </div>
      </div>

      {/* 截图喂料区 */}
      <div className="feeding-grid">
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
            <ImagePlus size={24} className="dropzone-icon" />
            <div className="dropzone-title">
              拖拽或点击上传截图（{images.length}/3 张）
            </div>
            <div className="dropzone-hint">
              建议：价格页 / 参数水洗标 / 店铺营业执照（仅本地预览）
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
        </div>

        {/* 右侧结构化表单 */}
        <div className="form-col">
          <div className="form-row-2">
            <label className={`field ${gapFields.has('brandAndModel') ? 'field-gap' : ''}`}>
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
            <label className={`field ${gapFields.has('shipFrom') ? 'field-gap' : ''}`}>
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

          <label className={`field ${gapFields.has('coreSpecText') ? 'field-gap' : ''}`}>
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

          <label className={`field ${gapFields.has('companyName') ? 'field-gap' : ''}`}>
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
        </div>
      </div>

      {/* 缺口拦截与 10 秒补全指引 */}
      {gaps.length > 0 ? (
        <div className="gap-alert">
          <div className="gap-alert-title">
            <AlertTriangle size={16} />
            检测到 {gaps.length} 项关键核查缺口（建议补全后再交由 Agent 联网穿透）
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
          关键喂料字段已齐备，可直接生成 Agent 排查指令进行联网穿透。
        </div>
      )}
    </section>
  );
};
