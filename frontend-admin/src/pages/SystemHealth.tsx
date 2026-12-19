import { useEffect, useState } from 'react'
import client from '../api/client'
import { uiConfirm } from '../components/UiDialog'

interface ErrorLogItem {
  timestamp: string
  method: string
  path: string
  status_code: number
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
  const [data, setData] = useState<SystemHealthData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(true)

  const loadHealth = async () => {
    try {
      const res = await client.get<SystemHealthData>('/admin/system/health')
      setData(res.data)
      setError('')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Không thể tải thông số hệ thống')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHealth()
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = setInterval(loadHealth, 10000)
    return () => clearInterval(timer)
  }, [autoRefresh])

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hệ thống & Log lỗi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Theo dõi trạng thái Backend, PostgreSQL, Redis, tài nguyên server và log lỗi 5xx gần đây
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
            Tự động cập nhật (10s)
          </button>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs transition-all cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-2xl text-sm font-medium">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200/80 animate-pulse" />
          ))}
        </div>
      ) : data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Backend API */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Backend API</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                  ● Hoạt động
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{formatUptime(data.uptime_seconds)}</div>
              <div className="text-xs text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                <span>Requests: <strong className="text-slate-700">{data.requests.total}</strong></span>
                <span>Lỗi 5xx: <strong className={data.requests.errors > 0 ? 'text-rose-600' : 'text-emerald-600'}>{data.requests.errors}</strong></span>
              </div>
            </div>

            {/* PostgreSQL */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">PostgreSQL</span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  data.postgres.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}>
                  ● {data.postgres.status === 'ok' ? 'Kết nối tốt' : 'Mất kết nối'}
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{data.postgres.latency_ms} ms</div>
              <div className="text-xs text-slate-500 pt-1 border-t border-slate-100 truncate">
                {data.postgres.error ? <span className="text-rose-600">{data.postgres.error}</span> : 'Độ trễ truy vấn SELECT 1'}
              </div>
            </div>

            {/* Redis */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Redis Cache</span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  data.redis.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}>
                  ● {data.redis.status === 'ok' ? 'Kết nối tốt' : 'Mất kết nối'}
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{data.redis.latency_ms} ms</div>
              <div className="text-xs text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                <span>RAM: <strong className="text-slate-700">{data.redis.used_memory}</strong></span>
                <span>Clients: <strong className="text-slate-700">{data.redis.connected_clients}</strong></span>
              </div>
            </div>

            {/* Server Resources */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Tài nguyên Server</span>
                <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  {data.server.cpu.cores} CPU
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{data.server.memory.percent}% RAM</div>
              <div className="text-xs text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                <span>{data.server.memory.used_mb} / {data.server.memory.total_mb} MB</span>
                <span>Load: <strong className="text-slate-700">{data.server.cpu.load_1m}</strong></span>
              </div>
            </div>
          </div>

          {/* Error Logs */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Log báo lỗi gần đây ({data.errors.length})</h2>
                <p className="text-xs text-slate-500 mt-0.5">Lưu tối đa 200 lỗi HTTP 5xx / Exception gần nhất của worker hiện tại</p>
              </div>
              {data.errors.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                >
                  Xóa log
                </button>
              )}
            </div>

            {data.errors.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Chưa có lỗi nào được ghi nhận. Hệ thống đang hoạt động ổn định.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="text-left px-4 py-3 whitespace-nowrap">Thời gian</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">Mã</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">Endpoint</th>
                      <th className="text-left px-4 py-3">Chi tiết lỗi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.errors.map((err, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                          {new Date(err.timestamp).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-100 text-rose-700">
                            {err.status_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                          <span className="font-bold text-indigo-600 mr-1.5">{err.method}</span>
                          {err.path}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-rose-700 break-all">
                          {err.detail}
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
