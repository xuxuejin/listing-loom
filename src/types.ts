export interface ProductFields {
  parentSku: string;
  itemCode: string;
  productName: string;
  originalPrice: string;
  salePrice: string;
  discount: string;
  available: string;
  fulfillment: string;
  currency: string;
  productFeatures: string[];
  attributes: Record<string, string>;
}

export interface CustomProductField {
  fieldName: string;
  presetValue: string;
}

export interface ProductDraft extends ProductFields {
  /** Kept for legacy drafts and the hidden export page only. */
  brandName?: string;
  id: string;
  createdAt: string;
  updatedAt: string;
  aiResult?: AIListingContent;
  customFields?: CustomProductField[];
}

export interface AIListingContent {
  productTitle: string;
  bullets: string[];
  productDescription: string;
  searchKeywords: string[];
  customFields?: Array<{ fieldName: string; value: string }>;
}

export interface ProductExtractionResult {
  product: ProductFields;
  warnings: string[];
  sourceUrl?: string;
  categoryPath?: string;
  /** Original API responses retained for backend diagnostics and future remapping. */
  rawPayload?: Record<string, unknown>;
}

export interface CaptureFilters {
  minAvailable: number;
  minDiscount: number;
}

export const emptyProduct = (): ProductFields => ({
  parentSku: '',
  itemCode: '',
  productName: '',
  originalPrice: '',
  salePrice: '',
  discount: '',
  available: '',
  fulfillment: '',
  currency: 'USD',
  productFeatures: [],
  attributes: {},
});

export const fieldLabels: Record<keyof ProductFields, string> = {
  parentSku: '父SKU',
  itemCode: 'Item Code',
  productName: 'Product Name',
  originalPrice: 'Original Price',
  salePrice: 'Sale Price',
  discount: 'Discount',
  available: 'Available',
  fulfillment: 'Fulfillment',
  currency: 'Currency',
  productFeatures: 'Product Features',
  attributes: 'Additional Product Attributes',
};
