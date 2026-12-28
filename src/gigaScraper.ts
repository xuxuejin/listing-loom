import type { ProductExtractionResult } from './types';
import { extractGigaProductData } from './scrapers/giga/extractProductData';

// Keep the old import path stable while platform page extraction lives in its
// own adapter, ready for additional supplier platforms.
export const extractProductData = extractGigaProductData;

interface GigaEndpointResult {
  status: number;
  url: string;
  data: unknown;
}

interface GigaPageApisResult {
  baseInfos: GigaEndpointResult;
  priceList: GigaEndpointResult;
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

export async function scrapeActiveTab(): Promise<ProductExtractionResult> {
  const tab = await getActiveTab();
  if (typeof tab?.id !== 'number') {
    throw new Error('没有找到浏览器当前选中的标签页，请切到商品页面后重试。');
  }

  try {
    const [apiExecution] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: async (): Promise<GigaPageApisResult> => {
        const currentUrl = new URL(location.href);
        const productId = currentUrl.searchParams.get('product_id');
        if (!productId) {
          throw new Error('当前页面地址中没有 product_id，请打开商品详情页后重试。');
        }

        const requestJson = async (route: string): Promise<GigaEndpointResult> => {
          const apiUrl = new URL('/index.php', location.origin);
          apiUrl.searchParams.set('route', route);
          apiUrl.searchParams.set('product_id', productId);
          const response = await fetch(apiUrl.href, {
            method: 'GET',
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          const rawText = await response.text();
          if (!response.ok) {
            throw new Error(
              `${route} 接口返回 HTTP ${response.status}：${rawText.slice(0, 300)}`,
            );
          }
          let data: unknown;
          try {
            data = JSON.parse(rawText);
          } catch {
            throw new Error(`${route} 接口没有返回有效 JSON：${rawText.slice(0, 300)}`);
          }
          return { url: apiUrl.href, status: response.status, data };
        };

        const [baseInfos, priceList] = await Promise.all([
          requestJson('/product/info/info/baseInfos'),
          requestJson('/product/info/price/list'),
        ]);
        return { baseInfos, priceList };
      },
    });
    const apiResult = apiExecution?.result;
    if (!apiResult) throw new Error('商品接口脚本没有返回数据。');

    console.info('[Listing Loom] gigab2b product APIs response', {
      baseInfos: apiResult.baseInfos,
      priceList: apiResult.priceList,
    });

    return {
      ...extractGigaProductData(apiResult.baseInfos.data, apiResult.priceList.data),
      sourceUrl: tab.url,
      rawPayload: {
        base_infos: apiResult.baseInfos.data as Record<string, unknown>,
        price_list: apiResult.priceList.data as Record<string, unknown>,
      },
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    throw new Error(`采集失败：${detail || '请确认扩展已获准访问当前商品网站。'}`);
  }
}
