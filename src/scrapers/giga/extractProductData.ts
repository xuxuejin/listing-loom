import type { ProductExtractionResult, ProductPreviewImage } from '../../types';

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string => {
  if (typeof value === 'string' || typeof value === 'number')
    return String(value).trim();
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return '';
};

const firstText = (...values: unknown[]): string => {
  for (const value of values) {
    const result = text(value);
    if (result) return result;
  }
  return '';
};

const read = (value: unknown, ...path: string[]): unknown => {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
};

function getProductInfo(response: unknown): JsonRecord {
  const root = isRecord(response) ? response : {};
  const candidates = [
    read(root, 'data', 'data', 'product_info'),
    read(root, 'data', 'product_info'),
    read(root, 'product_info'),
    read(root, 'data', 'data'),
    read(root, 'data'),
    root,
  ];
  const productInfo = candidates.find(
    (candidate) =>
      isRecord(candidate) &&
      (typeof candidate.sku === 'string' ||
        typeof candidate.product_name === 'string' ||
        isRecord(candidate.specification)),
  );
  if (!isRecord(productInfo)) {
    throw new Error('接口响应中没有找到 data.data.product_info 商品信息。');
  }
  return productInfo;
}

function getPriceInfo(response: unknown): JsonRecord {
  const root = isRecord(response) ? response : {};
  const candidates = [read(root, 'data', 'data'), read(root, 'data'), root];
  const priceInfo = candidates.find(
    (candidate) =>
      isRecord(candidate) &&
      (isRecord(candidate.base_price_info) ||
        isRecord(candidate.fulfillment_options) ||
        isRecord(candidate.quantity)),
  );
  return isRecord(priceInfo) ? priceInfo : {};
}

function htmlToTextList(value: unknown): string[] {
  const html = text(value);
  if (!html) return [];

  if (typeof DOMParser !== 'undefined') {
    const document = new DOMParser().parseFromString(html, 'text/html');
    const listItems = Array.from(document.querySelectorAll('li'))
      .map((item) => item.textContent?.replace(/\s+/g, ' ').trim() || '')
      .filter(Boolean);
    if (listItems.length) return listItems;
    const plainText =
      document.body.textContent?.replace(/\s+/g, ' ').trim() || '';
    return plainText ? [plainText] : [];
  }

  return html
    .replace(/<li\b[^>]*>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .split(/[\r\n]+/)
    .map((item) => item.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function getRetailReadyInfo(response: unknown, info: JsonRecord): JsonRecord {
  const candidates = [
    read(info, 'retail_ready_info'),
    read(response, 'data', 'product_info', 'retail_ready_info'),
    read(response, 'data', 'data', 'product_info', 'retail_ready_info'),
    read(response, 'product_info', 'retail_ready_info'),
    read(response, 'retail_ready_info'),
  ];
  return (
    candidates.find(
      (candidate): candidate is JsonRecord =>
        isRecord(candidate) && Object.keys(candidate).length > 0,
    ) ?? {}
  );
}

function extractPreviewImages(
  response: unknown,
  info: JsonRecord,
): ProductPreviewImage[] {
  const retailReadyInfo = getRetailReadyInfo(response, info);
  const imageRows = read(retailReadyInfo, 'images');
  if (Array.isArray(imageRows)) {
    const images = imageRows.flatMap((image) => {
      if (!isRecord(image)) return [];
      const name = text(image.name);
      const url = text(image.url).split(/[?#]/, 1)[0];
      return name && url ? [{ name, url }] : [];
    });
    if (images.length) return images;
  }

  const imageListCandidates = [
    read(info, 'image_list'),
    read(response, 'data', 'product_info', 'image_list'),
    read(response, 'data', 'data', 'product_info', 'image_list'),
    read(response, 'product_info', 'image_list'),
    read(response, 'image_list'),
  ];
  for (const candidate of imageListCandidates) {
    if (!Array.isArray(candidate)) continue;
    const images = candidate.flatMap((image) => {
      if (!isRecord(image)) return [];
      const url = text(image.popup).split(/[?#]/, 1)[0];
      return url ? [{ name: '', url }] : [];
    });
    if (images.length) return images;
  }

  return [];
}

function unitLabel(unit: string, kind: 'length' | 'weight'): string {
  const normalized = unit.toLocaleLowerCase();
  if (kind === 'length') {
    if (normalized.includes('英寸') || normalized.includes('inch'))
      return 'in.';
    if (normalized.includes('厘米') || normalized.includes('centimeter'))
      return 'cm';
    return unit;
  }
  if (normalized.includes('磅') || normalized.includes('pound')) return 'lbs.';
  if (
    normalized.includes('千克') ||
    normalized.includes('公斤') ||
    normalized.includes('kg')
  )
    return 'kg';
  return unit;
}

function addAttribute(
  attributes: Record<string, string>,
  label: string,
  value: unknown,
): void {
  const cleanLabel = label.replace(/\s+/g, ' ').trim();
  const cleanValue = text(value);
  if (!cleanLabel || !cleanValue || /^package\s*size\b/i.test(cleanLabel))
    return;
  attributes[cleanLabel] = cleanValue;
}

function addCustomFields(
  attributes: Record<string, string>,
  fields: unknown,
): void {
  if (!Array.isArray(fields)) return;
  for (const field of fields) {
    if (!isRecord(field)) continue;
    const label = firstText(
      field.property_name,
      field.field_name,
      field.name,
      field.title,
      field.label,
    );
    const value = firstText(
      field.property_value_name,
      field.field_value,
      field.value,
      field.content,
    );
    addAttribute(attributes, label, value);
  }
}

function moneyText(...values: unknown[]): string {
  for (const value of values) {
    if (isRecord(value)) {
      const amount = firstText(value.amount, value.value, value.price);
      if (amount) return amount;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value.toFixed(2);
    }
    const result = text(value);
    if (result) return result;
  }
  return '';
}

function currencyFromText(value: string): string {
  if (/\b(?:CAN|CAD)\s*\$/i.test(value)) return 'CAD';
  if (/\bUSD\s*\$/i.test(value)) return 'USD';
  return '';
}

function moneyNumber(value: string): number | undefined {
  const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return undefined;
  const amount = Number(match[0]);
  return Number.isFinite(amount) ? amount : undefined;
}

function quantityNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const match = String(value).replace(/,/g, '').match(/\d+/);
  if (!match) return undefined;
  const quantity = Number(match[0]);
  return Number.isFinite(quantity) ? quantity : undefined;
}

const propertyLabelMap: Record<string, string> = {
  颜色: 'Main Color',
  材质: 'Main Material',
  床架材质: 'Bed Frame Material',
  产品风格: 'Product Style',
  床垫尺寸: 'Bed Size',
  床尺寸: 'Bed Size',
  适用场景: 'Use Case',
};

/** Maps the gigab2b product and price JSON responses without inspecting the page DOM. */
export function extractGigaProductData(
  response: unknown,
  priceResponse?: unknown,
): ProductExtractionResult {
  const info = getProductInfo(response);
  const priceInfo = getPriceInfo(priceResponse);
  const basePriceInfo = isRecord(priceInfo.base_price_info)
    ? priceInfo.base_price_info
    : {};
  const specification = isRecord(info.specification) ? info.specification : {};
  const dimensions = isRecord(specification.product_dimensions)
    ? specification.product_dimensions
    : {};
  const assembled = isRecord(dimensions.assemble_info)
    ? dimensions.assemble_info
    : {};
  const packageSize = isRecord(specification.package_size)
    ? specification.package_size
    : {};
  const packageGeneral = isRecord(packageSize.general)
    ? packageSize.general
    : {};
  const lengthUnit = unitLabel(text(dimensions.unit_length), 'length');
  const weightUnit = unitLabel(text(dimensions.unit_weight), 'weight');
  const packageLengthUnit = unitLabel(
    firstText(
      packageSize.unit_length,
      packageSize.simple_unit_length,
      dimensions.unit_length,
    ),
    'length',
  );
  const packageWeightUnit = unitLabel(
    firstText(
      packageSize.unit_weight,
      packageSize.simple_unit_weight,
      dimensions.unit_weight,
    ),
    'weight',
  );
  const attributes: Record<string, string> = {};

  const origin = firstText(specification.origin_place, info.origin_place);
  addAttribute(attributes, 'Place of Origin', origin);
  addAttribute(
    attributes,
    'Product Type',
    firstText(specification.product_type_name, info.product_type_name),
  );
  addAttribute(
    attributes,
    `Assembled Length (${lengthUnit})`,
    assembled.length_show,
  );
  addAttribute(
    attributes,
    `Assembled Width (${lengthUnit})`,
    assembled.width_show,
  );
  addAttribute(
    attributes,
    `Assembled Height (${lengthUnit})`,
    assembled.height_show,
  );
  addAttribute(
    attributes,
    `Product Weight (${weightUnit})`,
    assembled.weight_show,
  );
  addAttribute(
    attributes,
    `Package Length (${packageLengthUnit})`,
    firstText(packageGeneral.length_show, packageGeneral.length),
  );
  addAttribute(
    attributes,
    `Package Width (${packageLengthUnit})`,
    firstText(packageGeneral.width_show, packageGeneral.width),
  );
  addAttribute(
    attributes,
    `Package Height (${packageLengthUnit})`,
    firstText(packageGeneral.height_show, packageGeneral.height),
  );
  addAttribute(
    attributes,
    `Package Weight (${packageWeightUnit})`,
    firstText(packageGeneral.weight_show, packageGeneral.weight),
  );

  if (Array.isArray(specification.property_infos)) {
    for (const property of specification.property_infos) {
      if (!isRecord(property)) continue;
      const sourceLabel = firstText(property.property_name, property.name);
      const label = propertyLabelMap[sourceLabel] || sourceLabel;
      addAttribute(
        attributes,
        label,
        firstText(property.property_value_name, property.value),
      );
    }
  }
  addCustomFields(attributes, specification.information_custom_field);
  addCustomFields(attributes, dimensions.dimensions_custom_field);

  const regularPriceText = moneyText(
    basePriceInfo.line_through_price,
    basePriceInfo.line_through_normal_price,
    basePriceInfo.price,
    info.original_price,
    info.market_price,
    read(info, 'price_info', 'original_price'),
  );
  const discountPriceText = moneyText(basePriceInfo.discount_price);
  const regularAmount = moneyNumber(regularPriceText);
  const discountAmount = moneyNumber(discountPriceText);
  const discountDetail = read(
    priceInfo,
    'discount_info',
    'current_discount',
    'discount_detail',
  );
  const explicitDiscount = isRecord(discountDetail)
    ? moneyNumber(text(discountDetail.discount))
    : undefined;
  const isPromotion =
    (explicitDiscount !== undefined && explicitDiscount > 0) ||
    (regularAmount !== undefined &&
      discountAmount !== undefined &&
      discountAmount > 0 &&
      discountAmount < regularAmount);
  const apiSalePriceText = isPromotion
    ? discountPriceText
    : moneyText(basePriceInfo.price, regularPriceText);
  const originalPriceText = isPromotion ? regularPriceText : apiSalePriceText;
  const salePriceText = apiSalePriceText;
  const originalAmount = moneyNumber(originalPriceText);
  const saleAmount = moneyNumber(salePriceText || originalPriceText);
  const computedDiscount =
    originalAmount !== undefined &&
    saleAmount !== undefined &&
    originalAmount > saleAmount &&
    originalAmount > 0
      ? Math.round(((originalAmount - saleAmount) / originalAmount) * 100)
      : undefined;

  const dropShip = read(priceInfo, 'fulfillment_options', 'drop_ship');
  const fulfillmentShown = isRecord(dropShip) ? text(dropShip.total_show) : '';
  const fulfillmentText = moneyText(
    isRecord(dropShip) ? dropShip.total_amount : undefined,
    fulfillmentShown,
    info.fulfillment_fee,
    info.shipping_fee,
  );
  const fulfillmentAmount = moneyNumber(fulfillmentText);
  const listedQuantity = quantityNumber(
    read(priceInfo, 'quantity', 'quantity'),
  );
  const distributedQuantities = read(
    priceInfo,
    'stock_distributions',
    'distributions',
  );
  const distributionQuantityList = Array.isArray(distributedQuantities)
    ? distributedQuantities
        .map((distribution) =>
          isRecord(distribution) ? quantityNumber(distribution.qty) : undefined,
        )
        .filter((quantity): quantity is number => quantity !== undefined)
    : [];
  const distributedQuantity = distributionQuantityList.length
    ? distributionQuantityList.reduce((total, quantity) => total + quantity, 0)
    : undefined;
  const directAvailable = [
    info.available,
    info.stock,
    info.stock_qty,
    info.quantity,
    read(info, 'inventory_info', 'available'),
    read(info, 'inventory_info', 'stock'),
  ]
    .map(quantityNumber)
    .find((quantity) => quantity !== undefined);
  const warehouseRows = read(
    info,
    'warehouse_service_information',
    'onsite_warehouse_list',
  );
  const warehouseQuantities = Array.isArray(warehouseRows)
    ? warehouseRows
        .map((warehouse) =>
          isRecord(warehouse) ? quantityNumber(warehouse.stock_qty) : undefined,
        )
        .filter((quantity): quantity is number => quantity !== undefined)
    : [];
  const warehouseAvailable = warehouseQuantities.length
    ? warehouseQuantities.reduce((total, quantity) => total + quantity, 0)
    : undefined;
  const available =
    listedQuantity !== undefined
      ? String(listedQuantity)
      : distributedQuantity !== undefined
        ? String(distributedQuantity)
        : directAvailable !== undefined
          ? String(directAvailable)
          : warehouseAvailable !== undefined
            ? String(warehouseAvailable)
            : '';

  const categoryInfo = Array.isArray(info.category_info)
    ? info.category_info
    : [];
  const categoryPath = categoryInfo
    .map((item) => (isRecord(item) ? text(item.name) : ''))
    .filter(Boolean)
    .join(' / ');
  const warnings: string[] = [];
  if (!originalPriceText && !salePriceText) {
    warnings.push('product_info 接口未包含原价或促销价。');
  }
  if (!available) warnings.push('product_info 接口未包含库存数量。');
  if (!fulfillmentText)
    warnings.push('product_info 接口未包含 Fulfillment 运费。');
  const currency = firstText(
    priceInfo.currency,
    priceInfo.currency_code,
    basePriceInfo.currency,
    currencyFromText(fulfillmentShown),
    currencyFromText(regularPriceText),
    'USD',
  );
  const retailReadyInfo = getRetailReadyInfo(response, info);
  const productDescription = firstText(
    read(retailReadyInfo, 'description_copy'),
  );

  return {
    product: {
      parentSku: '',
      itemCode: firstText(info.sku, specification.sku),
      productName: firstText(info.product_name, specification.product_name),
      productDescription,
      originalPrice: originalPriceText || salePriceText,
      salePrice: salePriceText || originalPriceText,
      discount: computedDiscount === undefined ? '' : `${computedDiscount}%`,
      available,
      fulfillment:
        fulfillmentAmount === undefined ? '' : fulfillmentAmount.toFixed(2),
      currency,
      productFeatures: htmlToTextList(info.characteristic),
      attributes,
      previewImages: extractPreviewImages(response, info),
    },
    warnings,
    categoryPath: categoryPath || undefined,
  };
}
