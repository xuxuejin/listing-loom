import { useState } from 'react';
import type { CaptureFilters, ProductFields } from '../types';
import { fieldLabels } from '../types';
import { DisclosureIcon } from './icons';

interface ProductFormProps {
  product: ProductFields;
  onProductChange: (product: ProductFields) => void;
  filters: CaptureFilters;
  onCapture: () => void;
  onFilterChange: (filters: CaptureFilters) => void;
  onClear: () => void;
  onSubmit: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  submitting: boolean;
  busy: boolean;
}

const fieldOrder: Array<keyof ProductFields> = [
  'itemCode',
  'productName',
  'productDescription',
  'originalPrice',
  'salePrice',
  'discount',
  'available',
  'fulfillment',
  'productFeatures',
  'attributes',
];

const buttonBase =
  'rounded-[9px] border border-transparent px-[13px] py-2.5 text-[11px] font-semibold transition hover:-translate-y-px disabled:cursor-wait disabled:opacity-60';

function featurePreview(value: string) {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= 76) return text;
  return `${text.slice(0, 42)} … ${text.slice(-28)}`;
}

function displayMoney(value: string, currency: string) {
  if (!value) return value;
  const prefix =
    currency === 'CAD' ? 'CAN$' : currency === 'USD' ? '$' : `${currency} `;
  return `${prefix}${value}`;
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-[var(--border)] py-3 last:border-b-0">
      <dt className="mb-1 text-[10px] font-semibold text-[var(--text-muted)]">
        {label}
      </dt>
      <dd className="m-0 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[var(--text-primary)]">
        {value || <span className="text-[var(--text-muted)]">未采集到</span>}
      </dd>
    </div>
  );
}

export function ProductForm({
  product,
  onProductChange,
  filters,
  onCapture,
  onFilterChange,
  onClear,
  onSubmit,
  onExportCsv,
  onExportJson,
  submitting,
  busy,
}: ProductFormProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  return (
    <section>
      <div className="flex items-end justify-between">
        <div>
          <p className="mb-1 mt-0 text-[9px] font-bold tracking-[.14em] text-[var(--text-muted)]">
            SOURCE CAPTURE
          </p>
          <h1 className="m-0 text-[22px] font-bold tracking-[-.04em]">
            商品信息
          </h1>
        </div>
      </div>
      <label className="mb-4 block text-[10px] font-semibold text-[var(--text-muted)]">
        父SKU
        <input
          value={product.parentSku}
          maxLength={128}
          onChange={(event) =>
            onProductChange({ ...product, parentSku: event.target.value })
          }
          placeholder="留空表示不指定父 SKU"
          className="mt-1.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs font-normal text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        />
      </label>
      <div className="mb-3.5">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="capture-filters"
          onClick={() => setFiltersOpen((open) => !open)}
          className="inline-flex w-fit items-center gap-1.5 border-0 bg-transparent p-0 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)]"
        >
          <DisclosureTriangle open={filtersOpen} />
          过滤条件
        </button>
        {filtersOpen && (
          <div id="capture-filters" className="mt-3 flex flex-col gap-3">
            <label className="flex items-center justify-between gap-3 text-[10px] font-medium text-[var(--text-muted)]">
              <span>库存需大于</span>
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  value={filters.minAvailable}
                  onChange={(event) =>
                    onFilterChange({
                      ...filters,
                      minAvailable: Math.max(0, Number(event.target.value)),
                    })
                  }
                  className="w-24 rounded-md border border-[var(--border)] px-2 py-1.5 text-right text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                <span>件</span>
              </span>
            </label>
            <label className="flex items-center justify-between gap-3 text-[10px] font-medium text-[var(--text-muted)]">
              <span>最低折扣</span>
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={filters.minDiscount}
                  onChange={(event) =>
                    onFilterChange({
                      ...filters,
                      minDiscount: Math.min(
                        100,
                        Math.max(0, Number(event.target.value)),
                      ),
                    })
                  }
                  className="w-24 rounded-md border border-[var(--border)] px-2 py-1.5 text-right text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                <span>%</span>
              </span>
            </label>
          </div>
        )}
      </div>
      <div className="mb-[17px] mt-4 flex gap-2">
        <button
          onClick={onCapture}
          disabled={busy}
          className={`${buttonBase} bg-forest text-[var(--accent-contrast)] shadow-sm`}
        >
          {busy ? '正在采集…' : '采集商品信息'}
        </button>
        <button
          onClick={onClear}
          className={`${buttonBase} border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]`}
        >
          清空
        </button>
      </div>
      <dl className="m-0 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3">
        {fieldOrder.map((key) =>
          key === 'attributes' ? (
            <div key={key} className="border-b border-[var(--border)] py-3">
              <dt className="mb-1 text-[10px] font-semibold text-[var(--text-muted)]">
                {fieldLabels.attributes}
              </dt>
              {Object.entries(product.attributes ?? {}).length ? (
                <dl className="m-0 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3 gap-y-2 text-[11px]">
                  {Object.entries(product.attributes).map(([name, value]) => (
                    <div key={name} className="contents">
                      <dt className="text-[var(--text-muted)]">{name}</dt>
                      <dd className="m-0 break-words text-[var(--text-primary)]">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <dd className="m-0 text-[12px] text-[var(--text-muted)]">
                  未采集到
                </dd>
              )}
            </div>
          ) : key === 'productFeatures' ? (
            <div key={key} className="border-b border-[var(--border)] py-3">
              <dt className="mb-1 text-[10px] font-semibold text-[var(--text-muted)]">
                {fieldLabels.productFeatures}
              </dt>
              {product.productFeatures.length ? (
                <ol className="m-0 list-decimal space-y-1 pl-5 text-[12px] leading-relaxed text-[var(--text-primary)]">
                  {product.productFeatures.map((feature, index) => (
                    <li key={`${index}-${feature}`} className="break-words">
                      {featurePreview(feature)}
                    </li>
                  ))}
                </ol>
              ) : (
                <dd className="m-0 text-[12px] text-[var(--text-muted)]">
                  未采集到
                </dd>
              )}
            </div>
          ) : (
            <div key={key}>
              <ReadOnlyField
                label={fieldLabels[key]}
                value={
                  typeof product[key] === 'string'
                    ? ['originalPrice', 'salePrice', 'fulfillment'].includes(
                        key,
                      )
                      ? displayMoney(product[key], product.currency)
                      : product[key]
                    : ''
                }
              />
            </div>
          ),
        )}
      </dl>

      <div className="sticky bottom-0 mt-3 grid grid-cols-3 gap-2 bg-mist py-3 pb-1">
        <button
          type="button"
          onClick={onSubmit}
          disabled={submitting}
          className={`${buttonBase} bg-forest text-[var(--accent-contrast)] shadow-sm`}
        >
          {submitting ? '正在提交…' : '提交'}
        </button>
        <button
          type="button"
          onClick={onExportCsv}
          disabled={submitting}
          className={`${buttonBase} border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)] disabled:opacity-60`}
        >
          导出 CSV
        </button>
        <button
          type="button"
          onClick={onExportJson}
          disabled={submitting}
          className={`${buttonBase} border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)] disabled:opacity-60`}
        >
          导出 JSON
        </button>
      </div>
    </section>
  );
}

function DisclosureTriangle({ open }: { open: boolean }) {
  return (
    <DisclosureIcon open={open} className="size-2.5 transition-transform" />
  );
}
