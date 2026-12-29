import type { ProductCreatePayload } from './products';

function downloadFile(content: BlobPart, fileName: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function safeFilePart(value: string): string {
  return (
    value.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'product'
  );
}

function payloadValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function escapeCsvCell(value: unknown): string {
  let text = payloadValue(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadProductJson(payload: ProductCreatePayload): void {
  const fileName = `${safeFilePart(payload.sku)}.json`;
  downloadFile(
    `${JSON.stringify(payload, null, 2)}\n`,
    fileName,
    'application/json;charset=utf-8',
  );
}

export function downloadProductCsv(payload: ProductCreatePayload): void {
  const columns = Object.keys(payload) as Array<keyof ProductCreatePayload>;
  const header = columns.map(escapeCsvCell).join(',');
  const row = columns.map((key) => escapeCsvCell(payload[key])).join(',');
  const csv = `\uFEFF${header}\r\n${row}\r\n`;
  const fileName = `${safeFilePart(payload.sku)}.csv`;
  downloadFile(csv, fileName, 'text/csv;charset=utf-8');
}
