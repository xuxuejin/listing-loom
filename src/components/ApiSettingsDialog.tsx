import { useEffect, useState } from 'react';
import {
  checkApiHealth,
  getApiBaseUrl,
  hasApiHostPermission,
  normalizeApiBaseUrl,
  requestApiHostPermission,
  saveApiBaseUrl,
} from '../api/config';

interface ApiSettingsDialogProps {
  onClose: () => void;
  onSaved: (apiBaseUrl: string) => void;
  onHealthCheckPassed: () => void;
}

export function ApiSettingsDialog({
  onClose,
  onSaved,
  onHealthCheckPassed,
}: ApiSettingsDialogProps) {
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);

  useEffect(() => {
    let active = true;
    void getApiBaseUrl()
      .then(async (savedUrl) => {
        const granted = await hasApiHostPermission(savedUrl);
        if (!active) return;
        setApiBaseUrl(savedUrl);
        setPermissionGranted(granted);
      })
      .catch(() => {
        if (active) setMessage('无法读取扩展中的 API 设置。');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    let normalized: string;
    try {
      normalized = normalizeApiBaseUrl(apiBaseUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'API 地址无效。');
      setMessageIsError(true);
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      // Call request directly from this click handler so Chrome can show its
      // runtime permission prompt while the user gesture is still active.
      const granted = await requestApiHostPermission(normalized);
      if (!granted) {
        setPermissionGranted(false);
        setMessage('未获得该 API 地址的访问权限。');
        setMessageIsError(true);
        return;
      }
      await saveApiBaseUrl(normalized);
      setApiBaseUrl(normalized);
      setPermissionGranted(true);
      onSaved(normalized);
      setMessage('API 地址已保存并授权。');
      setMessageIsError(false);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : '保存 API 设置失败。',
      );
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  async function handleHealthCheck() {
    let normalized: string;
    try {
      normalized = normalizeApiBaseUrl(apiBaseUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'API 地址无效。');
      setMessageIsError(true);
      return;
    }

    setBusy(true);
    setMessage('正在检查服务…');
    setMessageIsError(false);
    try {
      if (!(await hasApiHostPermission(normalized))) {
        throw new Error('请先保存并授权该 API 地址。');
      }
      await checkApiHealth(normalized);
      setMessage('');
      onHealthCheckPassed();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '连接检查失败。');
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 px-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-settings-title"
        className="w-full max-w-[390px] rounded-2xl border border-[#d9dee5] bg-white p-5 text-[#1f2937] shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="api-settings-title" className="m-0 text-base font-bold">
              商品服务 API
            </h2>
            <p className="mb-0 mt-1 text-xs leading-relaxed text-[#647084]">
              设置接收商品信息的 FastAPI 服务地址。
            </p>
          </div>
          <span
            className={`mt-0.5 shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${permissionGranted ? 'bg-[#e7f5eb] text-[#287545]' : 'bg-[#f1f3f5] text-[#687386]'}`}
          >
            {permissionGranted ? '已授权' : '未授权'}
          </span>
        </div>

        <label className="block text-xs font-semibold text-[#374151]">
          API 根地址
          <input
            type="url"
            value={apiBaseUrl}
            onChange={(event) => {
              const nextUrl = event.target.value;
              setApiBaseUrl(nextUrl);
              try {
                void hasApiHostPermission(nextUrl).then(setPermissionGranted);
              } catch {
                setPermissionGranted(false);
              }
            }}
            placeholder="https://api.example.com"
            spellCheck={false}
            className="mt-1.5 w-full rounded-lg border border-[#d9dee5] bg-white px-3 py-2.5 text-sm font-normal text-[#1f2937] outline-none focus:border-[#287545]"
          />
        </label>
        <p className="mb-0 mt-2 text-[10px] leading-relaxed text-[#647084]">
          插件会向此地址申请主机访问权限，并提交到
          <code className="mx-1 rounded bg-[#f1f3f5] px-1 py-0.5 text-[10px]">
            /api/v1/products/
          </code>
          。
        </p>

        <div aria-live="polite" className="min-h-6 pt-2 text-[11px]">
          {message && (
            <p
              className={
                messageIsError ? 'm-0 text-[#b53131]' : 'm-0 text-[#287545]'
              }
            >
              {message}
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleHealthCheck()}
            className="rounded-lg border border-[#d9dee5] bg-white px-3 py-2 text-xs font-semibold text-[#374151] disabled:opacity-60"
          >
            测试服务
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-[#d9dee5] bg-white px-3 py-2 text-xs font-semibold text-[#374151] disabled:opacity-60"
          >
            关闭
          </button>
          <button
            type="button"
            disabled={busy || !apiBaseUrl.trim()}
            onClick={() => void handleSave()}
            className="rounded-lg bg-[#287545] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {busy ? '处理中…' : '保存并授权'}
          </button>
        </div>
      </section>
    </div>
  );
}
