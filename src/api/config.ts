const API_BASE_URL_KEY = 'listingLoomApiBaseUrl';
export const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000';

export function normalizeApiBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('请输入完整的 API 地址，例如 http://127.0.0.1:8000。');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('API 地址必须使用 HTTP 或 HTTPS。');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('API 地址不能包含用户名、密码、查询参数或片段。');
  }

  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

function permissionPattern(apiBaseUrl: string): string {
  const url = new URL(normalizeApiBaseUrl(apiBaseUrl));
  return `${url.protocol}//${url.hostname}/*`;
}

export function apiEndpoint(apiBaseUrl: string, path: string): string {
  const base = normalizeApiBaseUrl(apiBaseUrl);
  return `${base}/${path.replace(/^\/+/, '')}`;
}

export async function getApiBaseUrl(): Promise<string> {
  const stored = (await chrome.storage.local.get(API_BASE_URL_KEY))[
    API_BASE_URL_KEY
  ];
  if (typeof stored !== 'string') return DEFAULT_API_BASE_URL;
  try {
    return normalizeApiBaseUrl(stored);
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

export async function saveApiBaseUrl(apiBaseUrl: string): Promise<void> {
  const normalized = normalizeApiBaseUrl(apiBaseUrl);
  await chrome.storage.local.set({ [API_BASE_URL_KEY]: normalized });
}

export function requestApiHostPermission(apiBaseUrl: string): Promise<boolean> {
  return chrome.permissions.request({
    origins: [permissionPattern(apiBaseUrl)],
  });
}

export function hasApiHostPermission(apiBaseUrl: string): Promise<boolean> {
  return chrome.permissions.contains({
    origins: [permissionPattern(apiBaseUrl)],
  });
}

export async function checkApiHealth(apiBaseUrl: string): Promise<void> {
  const endpoint = 'health/live';
  let response: Response;
  try {
    response = await fetch(apiEndpoint(apiBaseUrl, endpoint), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error('连接失败，请确认 API 服务已启动且地址可以访问。');
  }
  if (!response.ok) {
    throw new Error(`${endpoint} 检查失败（HTTP ${response.status}）。`);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(`${endpoint} 返回的不是有效 JSON。`);
  }
  if (
    typeof result !== 'object' ||
    result === null ||
    !('status' in result) ||
    result.status !== 'ok'
  ) {
    throw new Error(`${endpoint} 返回异常，预期响应为 { "status": "ok" }。`);
  }
}
