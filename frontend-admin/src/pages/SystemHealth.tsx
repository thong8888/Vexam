import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import client from '../api/client'
import { uiConfirm } from '../components/UiDialog'
import HamsterLoader from '../components/HamsterLoader'

interface ErrorLogItem {
  timestamp: string
  method: string
  path: string
  status_code: number
  detail: string
}

interface AuditLogItem {
  id: string
  created_at: string
  username: string
  action: string
  ip_address: string
  user_agent: string
  detail: string
}

interface SystemHealthData {
  uptime_seconds: number
  requests: { total: number; errors: number }
  postgres: { status: string; latency_ms: number; error: string | null }
  redis: {
    status: string
    latency_ms: number
    used_memory: string
    connected_clients: number
    error: string | null
  }
  server: {
    memory: { total_mb: number; used_mb: number; percent: number }
    cpu: { load_1m: number; load_5m: number; load_15m: number; cores: number }
  }
  errors: ErrorLogItem[]
}

function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m ${s}s`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export default function SystemHealthPage() {
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [darkMode, setDarkMode] = useState(() => document.querySelector('.vexam-dark') !== null)

  useEffect(() => {
    const check = () => setDarkMode(document.querySelector('.vexam-dark') !== null)
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const {
    data = null,
    isLoading: loading,
    error: queryError,
    refetch: loadHealth,
  } = useQuery({
    queryKey: ['system-health'],
    queryFn: async ({ signal }) => {
      const res = await client.get<SystemHealthData>('/admin/system/health', { signal })
      return res.data
    },
    staleTime: 5_000,
    refetchInterval: autoRefresh ? 10_000 : false,
    refetchIntervalInBackground: false,
  })
  const { data: auditLogs = [] } = useQuery<AuditLogItem[]>({
    queryKey: ['audit-logs'],
    queryFn: async ({ signal }) => (await client.get<AuditLogItem[]>('/admin/system/audit-logs', { signal })).data,
    staleTime: 10_000,
    refetchInterval: autoRefresh ? 15_000 : false,
    refetchIntervalInBackground: false,
  })
  const error = (queryError as any)?.response?.data?.detail || (queryError ? 'Không thể tải thông số hệ thống' : '')

  const handleClearLogs = async () => {
    const ok = await uiConfirm('Xóa toàn bộ log lỗi đang lưu trong bộ nhớ?')
    if (!ok) return
    try {
      await client.post('/admin/system/errors/clear')
      await loadHealth()
    } catch {
      // ignore
    }
  }

  const allHealthy = data && data.postgres.status === 'ok' && data.redis.status === 'ok'
  const ramPct = data?.server.memory.percent ?? 0
  const ramBarColor = ramPct >= 85 ? 'bg-rose-500' : ramPct >= 70 ? 'bg-amber-400' : 'bg-cyan-400'

  return (
    <div className={`-m-6 p-6 min-h-screen space-y-6 transition-colors duration-300 ${darkMode ? 'bg-[#090d16]' : 'bg-slate-100'}`}>
      {/* Header */}
      <div className={`rounded-2xl border p-6 shadow-sm flex flex-wrap items-center justify-between gap-4 transition-colors ${
        darkMode ? 'bg-slate-900/90 border-slate-800 shadow-lg' : 'bg-white border-slate-200/80'
      }`}>
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
              darkMode ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
            }`}>
              <span className={`w-2 h-2 rounded-full animate-pulse ${darkMode ? 'bg-cyan-400' : 'bg-cyan-600'}`} />
              Giám sát trực tiếp
            </span>
            {data && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  allHealthy
                    ? darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : darkMode ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {allHealthy ? 'Tất cả dịch vụ ổn định' : 'Có dịch vụ gặp sự cố'}
              </span>
            )}
          </div>
          <h1 className={`text-2xl font-bold tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Trung tâm Giám sát Hệ thống
          </h1>
          <p className={`text-sm ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Theo dõi hiệu năng Backend, PostgreSQL, Redis, tài nguyên máy chủ và nhật ký lỗi theo thời gian thực
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
              autoRefresh
                ? darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : darkMode ? 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
            Tự động (10s)
          </button>
          <button
            type="button"
            onClick={() => loadHealth()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition-all cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-950/90 border border-rose-800 text-rose-200 px-4 py-3 rounded-2xl text-sm font-medium">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="py-16 flex items-center justify-center">
          <HamsterLoader size="lg" label="Đang tải thông số hệ thống..." />
        </div>
      ) : data && (
        <>
          {/* Telemetry Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Backend API */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
              darkMode ? 'bg-slate-900/90 border-slate-800 shadow-md' : 'bg-white border-slate-200/80 shadow-xs'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    darkMode ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20' : 'bg-indigo-50 text-indigo-600 border-indigo-100'
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </div>
                  <span className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>Backend API</span>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                  darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}>
                  ● Hoạt động
                </span>
              </div>
              <div>
                <div className={`text-3xl font-bold font-mono tabular-nums tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                  {formatUptime(data.uptime_seconds)}
                </div>
                <div className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Thời gian hoạt động liên tục</div>
              </div>
              <div className={`text-sm flex items-center justify-between pt-3 border-t ${darkMode ? 'text-slate-400 border-slate-800/80' : 'text-slate-500 border-slate-100'}`}>
                <span>Yêu cầu: <strong className={`font-mono ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>{data.requests.total}</strong></span>
                <span>Lỗi 5xx: <strong className={`font-mono ${data.requests.errors > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{data.requests.errors}</strong></span>
              </div>
            </div>

            {/* PostgreSQL */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
              darkMode ? 'bg-slate-900/90 border-slate-800 shadow-md' : 'bg-white border-slate-200/80 shadow-xs'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    darkMode ? 'bg-sky-500/15 text-sky-400 border-sky-500/20' : 'bg-sky-50 text-sky-600 border-sky-100'
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <ellipse cx="12" cy="5" rx="9" ry="3" />
                      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                      <path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
                    </svg>
                  </div>
                  <span className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>PostgreSQL</span>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                  data.postgres.status === 'ok'
                    ? darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : darkMode ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  ● {data.postgres.status === 'ok' ? 'Ổn định' : 'Mất kết nối'}
                </span>
              </div>
              <div>
                <div className={`text-3xl font-bold font-mono tabular-nums tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                  {data.postgres.latency_ms} <span className={`text-base font-normal ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>ms</span>
                </div>
                <div className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Độ trễ truy vấn dữ liệu</div>
              </div>
              <div className={`text-sm pt-3 border-t truncate ${darkMode ? 'border-slate-800/80' : 'border-slate-100'}`}>
                {data.postgres.error ? (
                  <span className="text-rose-500">{data.postgres.error}</span>
                ) : (
                  <span className={`font-medium ${darkMode ? 'text-cyan-400' : 'text-cyan-700'}`}>Kết nối cơ sở dữ liệu tốt</span>
                )}
              </div>
            </div>

            {/* Redis */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
              darkMode ? 'bg-slate-900/90 border-slate-800 shadow-md' : 'bg-white border-slate-200/80 shadow-xs'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    darkMode ? 'bg-amber-500/15 text-amber-400 border-amber-500/20' : 'bg-amber-50 text-amber-600 border-amber-100'
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  </div>
                  <span className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>Redis Cache</span>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                  data.redis.status === 'ok'
                    ? darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : darkMode ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  ● {data.redis.status === 'ok' ? 'Ổn định' : 'Mất kết nối'}
                </span>
              </div>
              <div>
                <div className={`text-3xl font-bold font-mono tabular-nums tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                  {data.redis.latency_ms} <span className={`text-base font-normal ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>ms</span>
                </div>
                <div className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Độ trễ phản hồi bộ nhớ đệm</div>
              </div>
              <div className={`text-sm flex items-center justify-between pt-3 border-t ${darkMode ? 'text-slate-400 border-slate-800/80' : 'text-slate-500 border-slate-100'}`}>
                <span>RAM: <strong className={`font-mono ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>{data.redis.used_memory}</strong></span>
                <span>Kết nối: <strong className={`font-mono ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>{data.redis.connected_clients}</strong></span>
              </div>
            </div>

            {/* Server Resources */}
            <div className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
              darkMode ? 'bg-slate-900/90 border-slate-800 shadow-md' : 'bg-white border-slate-200/80 shadow-xs'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                    darkMode ? 'bg-violet-500/15 text-violet-400 border-violet-500/20' : 'bg-violet-50 text-violet-600 border-violet-100'
                  }`}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="4" width="16" height="16" rx="2" />
                      <rect x="9" y="9" width="6" height="6" />
                      <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
                    </svg>
                  </div>
                  <span className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>Máy chủ</span>
                </div>
                <span className={`text-xs font-semibold border px-2.5 py-0.5 rounded-md ${
                  darkMode ? 'text-violet-300 bg-violet-500/15 border-violet-500/20' : 'text-violet-700 bg-violet-50 border-violet-200'
                }`}>
                  {data.server.cpu.cores} nhân CPU
                </span>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <span className={`text-3xl font-bold font-mono tabular-nums tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>{ramPct}%</span>
                  <span className={`text-xs font-mono ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    {data.server.memory.used_mb} / {data.server.memory.total_mb} MB
                  </span>
                </div>
                <div className={`w-full h-2 rounded-full overflow-hidden mt-2.5 ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${ramBarColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, ramPct))}%` }}
                  />
                </div>
              </div>
              <div className={`text-sm flex items-center justify-between pt-3 border-t ${darkMode ? 'text-slate-400 border-slate-800/80' : 'text-slate-500 border-slate-100'}`}>
                <span>Tải CPU (1p / 5p):</span>
                <strong className={`font-mono ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>{data.server.cpu.load_1m} / {data.server.cpu.load_5m}</strong>
              </div>
            </div>
          </div>

          {/* Error Logs Console */}
          <div className={`rounded-2xl border shadow-sm overflow-hidden transition-colors ${
            darkMode ? 'bg-slate-900/90 border-slate-800 shadow-lg' : 'bg-white border-slate-200/80'
          }`}>
            <div className={`px-6 py-4 border-b flex items-center justify-between ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50/80 border-slate-200/80'
            }`}>
              <div className="flex items-center gap-3.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                  <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                  <span className="w-3 h-3 rounded-full bg-emerald-500/80" />
                </div>
                <div>
                  <h2 className={`text-sm font-bold ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                    Nhật ký lỗi hệ thống ({data.errors.length})
                  </h2>
                  <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    Lưu tối đa 200 lỗi HTTP 5xx hoặc ngoại lệ gần nhất của worker hiện tại
                  </p>
                </div>
              </div>
              {data.errors.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    darkMode
                      ? 'text-rose-300 bg-rose-950/60 hover:bg-rose-900/80 border-rose-800/80'
                      : 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                  }`}
                >
                  Xóa nhật ký
                </button>
              )}
            </div>

            {data.errors.length === 0 ? (
              <div className="py-14 text-center space-y-2.5">
                <div className={`w-11 h-11 rounded-full border flex items-center justify-center mx-auto ${
                  darkMode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                }`}>
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <div className={`text-base font-semibold ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>Chưa ghi nhận lỗi nào</div>
                <div className={`text-sm ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>Mọi yêu cầu đến hệ thống đều đang được xử lý bình thường.</div>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className={`border-b text-xs uppercase sticky top-0 ${
                    darkMode ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}>
                    <tr>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Thời gian</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Mã lỗi</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Đường dẫn</th>
                      <th className="text-left px-5 py-3">Chi tiết lỗi</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${darkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                    {data.errors.map((err, idx) => (
                      <tr key={idx} className={`transition-colors ${darkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}>
                        <td className={`px-5 py-3 text-xs font-mono whitespace-nowrap ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {new Date(err.timestamp).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded text-xs font-mono font-bold border ${
                            darkMode ? 'bg-rose-500/20 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {err.status_code}
                          </span>
                        </td>
                        <td className={`px-5 py-3 text-xs font-mono whitespace-nowrap ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                          <span className={`font-bold mr-1.5 ${darkMode ? 'text-cyan-400' : 'text-indigo-600'}`}>{err.method}</span>
                          {err.path}
                        </td>
                        <td className={`px-5 py-3 text-xs font-mono break-all ${darkMode ? 'text-rose-300' : 'text-rose-700'}`}>
                          {err.detail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Audit Logs */}
          <div className={`rounded-2xl border shadow-sm overflow-hidden transition-colors ${
            darkMode ? 'bg-slate-900/90 border-slate-800 shadow-lg' : 'bg-white border-slate-200/80'
          }`}>
            <div className={`px-6 py-4 border-b flex items-center justify-between ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50/80 border-slate-200/80'
            }`}>
              <div>
                <h2 className={`text-sm font-bold ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                  Nhật ký bảo mật &amp; thao tác (Audit Log · {auditLogs.length})
                </h2>
                <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  50 sự kiện đăng nhập, 2FA, đổi mật khẩu và khóa tài khoản gần nhất
                </p>
              </div>
            </div>
            {auditLogs.length === 0 ? (
              <div className={`py-10 text-center text-sm ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Chưa có bản ghi Audit Log nào.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className={`border-b text-xs uppercase sticky top-0 ${
                    darkMode ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}>
                    <tr>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Thời gian</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Tài khoản</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Hành động</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">IP</th>
                      <th className="text-left px-5 py-3 whitespace-nowrap">Thiết bị / Trình duyệt</th>
                      <th className="text-left px-5 py-3">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${darkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                    {auditLogs.map((log) => (
                      <tr key={log.id} className={`transition-colors ${darkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}`}>
                        <td className={`px-5 py-2.5 text-xs font-mono whitespace-nowrap ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {new Date(log.created_at).toLocaleString('vi-VN')}
                        </td>
                        <td className={`px-5 py-2.5 text-xs font-semibold whitespace-nowrap ${darkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                          {log.username || '-'}
                        </td>
                        <td className="px-5 py-2.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-xs font-mono font-semibold ${
                            log.action.includes('failed') || log.action.includes('locked')
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-indigo-500/15 text-indigo-400'
                          }`}>
                            {log.action}
                          </span>
                        </td>
                        <td className={`px-5 py-2.5 text-xs font-mono whitespace-nowrap ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {log.ip_address}
                        </td>
                        <td
                          title={log.user_agent || ''}
                          className={`px-5 py-2.5 text-xs max-w-[200px] truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}
                        >
                          {log.user_agent || '-'}
                        </td>
                        <td className={`px-5 py-2.5 text-xs ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                          {log.detail || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
