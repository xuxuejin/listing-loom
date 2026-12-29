import type { ProductFields, ProductPreviewImage } from '../types';
import { apiEndpoint, getApiBaseUrl, hasApiHostPermission } from './config';

export interface ProductCreatePayload {
  parent_sku: string | null;
  sku: string;
  source_platform: string;
  source_url: string | null;
  category_path: string | null;
  title: string;
  product_description: string | null;
  price: number | null;
  original_price: number | null;
  discount: number;
  shipping_fee: number | null;
  currency: string;
  stock: number | null;
  product_length: string | null;
  product_width: string | null;
  product_height: string | null;
  product_weight: string | null;
  package_length: string | null;
  package_width: string | null;
  package_height: string | null;
  package_weight: string | null;
  basic_info: Record<string, unknown>;
  product_features: string[];
  preview_images: ProductPreviewImage[];
  media_status: 'none';
  raw_payload: Record<string, unknown>;
}

function sourceDomain(sourceUrl: string): string {
  try {
    return new URL(sourceUrl).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function numberOrNull(value: string): number | null {
  const cleaned = value
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '')
    .trim();
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

function attributeValue(
  attributes: Record<string, string>,
  pattern: RegExp,
): { label: string; value: string } | null {
  const found = Object.entries(attributes).find(([label]) =>
    pattern.test(label),
  );
  if (!found?.[1]?.trim()) return null;
  return { label: found[0], value: found[1].trim() };
}

function withOriginalUnit(
  attributes: Record<string, string>,
  pattern: RegExp,
): string | null {
  const item = attributeValue(attributes, pattern);
  if (!item) return null;
  const unit = item.label.match(/\(([^)]+)\)/)?.[1]?.trim();
  return unit &&
    !item.value.toLocaleLowerCase().includes(unit.toLocaleLowerCase())
    ? `${item.value} ${unit}`
    : item.value;
}

const duplicateDimensionAttribute =
  /^(?:assembled\s+(?:length|width|height)|product\s+weight|package\s+(?:length|width|height|weight))\b/i;

const excludedRawKeys = new Set([
  'other_info',
  'seller_info',
  'thumb_url',
  'warehouse_service_information',
  'handling_time_info',
  'onsite_warehouse_list',
  'supported_operations_info',
  'storage_fee_info',
]);

function keepProductRawData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(keepProductRawData);
  if (typeof value !== 'object' || value === null) return value;

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, nestedValue]) =>
      excludedRawKeys.has(key.toLocaleLowerCase())
        ? []
        : [[key, keepProductRawData(nestedValue)]],
    ),
  );
}

export function buildProductCreatePayload(
  product: ProductFields,
  sourceUrl: string,
  categoryPath: string,
  rawSourcePayload?: Record<string, unknown>,
): ProductCreatePayload {
  const price = numberOrNull(product.salePrice || product.originalPrice);
  const originalPrice = numberOrNull(
    product.originalPrice || product.salePrice,
  );
  const shippingFee = numberOrNull(product.fulfillment);
  const stockValue = numberOrNull(product.available);
  const basicInfo = Object.fromEntries(
    Object.entries(product.attributes).filter(
      ([label]) => !duplicateDimensionAttribute.test(label),
    ),
  );

  return {
    parent_sku: product.parentSku.trim() || null,
    sku: product.itemCode.trim(),
    source_platform: sourceDomain(sourceUrl),
    source_url: sourceUrl || null,
    category_path: categoryPath || null,
    title: product.productName.trim(),
    product_description: product.productDescription.trim() || null,
    price,
    original_price: originalPrice,
    discount: numberOrNull(product.discount) ?? 0,
    shipping_fee: shippingFee,
    currency: product.currency.trim() || 'USD',
    stock: stockValue === null ? null : Math.trunc(stockValue),
    product_length: withOriginalUnit(
      product.attributes,
      /^assembled\s+length\b/i,
    ),
    product_width: withOriginalUnit(
      product.attributes,
      /^assembled\s+width\b/i,
    ),
    product_height: withOriginalUnit(
      product.attributes,
      /^assembled\s+height\b/i,
    ),
    product_weight: withOriginalUnit(
      product.attributes,
      /^product\s+weight\b/i,
    ),
    package_length: withOriginalUnit(
      product.attributes,
      /^package\s+length\b/i,
    ),
    package_width: withOriginalUnit(product.attributes, /^package\s+width\b/i),
    package_height: withOriginalUnit(
      product.attributes,
      /^package\s+height\b/i,
    ),
    package_weight: withOriginalUnit(
      product.attributes,
      /^package\s+weight\b/i,
    ),
    basic_info: basicInfo,
    product_features: [...product.productFeatures],
    preview_images: product.previewImages.map(({ name, url }) => ({
      name,
      url,
    })),
    media_status: 'none',
    raw_payload: rawSourcePayload
      ? {
          source_api: keepProductRawData(rawSourcePayload) as Record<
            string,
            unknown
          >,
        }
      : {},
  };
}

export async function createProduct(
  payload: ProductCreatePayload,
): Promise<void> {
  const apiBaseUrl = await getApiBaseUrl();
  if (!(await hasApiHostPermission(apiBaseUrl))) {
    throw new Error('尚未授权访问当前 API 地址，请打开 API 设置并保存授权。');
  }

  let response: Response;
  try {
    response = await fetch(apiEndpoint(apiBaseUrl, 'api/v1/products/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      `无法连接商品服务 ${apiBaseUrl}，请确认服务已启动并允许扩展访问。`,
    );
  }

  if (response.ok) return;
  const responseText = await response.text();
  let detail = responseText;
  try {
    const data = JSON.parse(responseText) as {
      detail?: unknown;
      message?: unknown;
    };
    const serverMessage = data.detail ?? data.message;
    if (typeof serverMessage === 'string') detail = serverMessage;
    else if (serverMessage !== undefined)
      detail = JSON.stringify(serverMessage);
  } catch {
    // Keep plain text response bodies as the diagnostic.
  }
  throw new Error(
    `商品提交失败（HTTP ${response.status}）${detail ? `：${detail}` : ''}`,
  );
}
