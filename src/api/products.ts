import type { ProductFields } from '../types';
import { apiEndpoint, getApiBaseUrl, hasApiHostPermission } from './config';

export interface ProductCreatePayload {
  parent_sku: string | null;
  sku: string;
  source_platform: string;
  source_url: string | null;
  category_path: string | null;
  title: string;
  price: number | null;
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
  preview_images: string[];
  asset_package_url: string | null;
  oss_images: string[];
  media_status: 'none';
  media_error: string | null;
  raw_payload: Record<string, unknown>;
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

export function buildProductCreatePayload(
  product: ProductFields,
  sourceUrl: string,
  categoryPath: string,
  rawSourcePayload?: Record<string, unknown>,
): ProductCreatePayload {
  const price = numberOrNull(product.salePrice || product.originalPrice);
  const shippingFee = numberOrNull(product.fulfillment);
  const stockValue = numberOrNull(product.available);
  const basicInfo = {
    ...product.attributes,
    original_price: product.originalPrice || null,
    sale_price: product.salePrice || null,
    discount: product.discount || null,
  };

  return {
    parent_sku: product.parentSku.trim() || null,
    sku: product.itemCode.trim(),
    source_platform: 'giga',
    source_url: sourceUrl || null,
    category_path: categoryPath || null,
    title: product.productName.trim(),
    price,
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
    preview_images: [],
    asset_package_url: null,
    oss_images: [],
    media_status: 'none',
    media_error: null,
    raw_payload: {
      parent_sku: product.parentSku.trim() || null,
      sku: product.itemCode,
      source_platform: 'giga',
      source_url: sourceUrl || null,
      category_path: categoryPath || null,
      product,
      source_api: rawSourcePayload ?? null,
    },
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
