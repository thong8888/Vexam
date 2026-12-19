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

  const allHealthy = data && data.postgres.status === 'ok' && data.redis.status === 'ok'
  const ramPct = data?.server.memory.percent ?? 0
  const ramBarColor = ramPct >= 85 ? 'bg-rose-500' : ramPct >= 70 ? 'bg-amber-400' : 'bg-cyan-400'

  return (
    <div className="-m-6 p-6 min-h-screen bg-[#090d16] space-y-5">
      {/* Command Center Header */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-widest bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              NOC TELEMETRY
            </span>
            {data && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
                  allHealthy
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                }`}
              >
                {allHealthy ? 'ALL SYSTEMS OPERATIONAL' : 'DEGRADED SERVICE'}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            System Telemetry &amp; Diagnostics
          </h1>
          <p className="text-xs font-mono text-slate-400">
            API Gateway · PostgreSQL · Redis Cache · Host Compute · 5xx Error Stream
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono font-semibold border transition-all cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
            LIVE 10s
          </button>
          <button
            type="button"
            onClick={loadHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition-all cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-950/90 border border-rose-800 text-rose-200 px-4 py-3 rounded-2xl text-xs font-mono">
          [ERR] {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-slate-900 rounded-2xl border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : data && (
        <>
          {/* Dark Telemetry Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Backend API */}
            <div className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-md flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">Backend API</span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  ● ONLINE
                </span>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white tracking-tight">
                  {formatUptime(data.uptime_seconds)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Worker Uptime</div>
              </div>
              <div className="text-xs font-mono text-slate-400 flex items-center justify-between pt-2.5 border-t border-slate-800/80">
                <span>REQ: <strong className="text-slate-200">{data.requests.total}</strong></span>
                <span>5XX: <strong className={data.requests.errors > 0 ? 'text-rose-400' : 'text-emerald-400'}>{data.requests.errors}</strong></span>
              </div>
            </div>

            {/* PostgreSQL */}
            <div className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-md flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/20 flex items-center justify-center">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <ellipse cx="12" cy="5" rx="9" ry="3" />
                      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                      <path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">PostgreSQL</span>
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                  data.postgres.status === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                }`}>
                  ● {data.postgres.status === 'ok' ? 'HEALTHY' : 'DOWN'}
                </span>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white tracking-tight">
                  {data.postgres.latency_ms} <span className="text-sm font-normal text-slate-400">ms</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Query Latency (SELECT 1)</div>
              </div>
              <div className="text-xs font-mono pt-2.5 border-t border-slate-800/80 truncate">
                {data.postgres.error ? (
                  <span className="text-rose-400">{data.postgres.error}</span>
                ) : (
                  <span className="text-cyan-400">Pool Connected</span>
                )}
              </div>
            </div>

            {/* Redis */}
            <div className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-md flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/20 flex items-center justify-center">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">Redis Cache</span>
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                  data.redis.status === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                }`}>
                  ● {data.redis.status === 'ok' ? 'HEALTHY' : 'DOWN'}
                </span>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white tracking-tight">
                  {data.redis.latency_ms} <span className="text-sm font-normal text-slate-400">ms</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">PING Round-trip</div>
              </div>
              <div className="text-xs font-mono text-slate-400 flex items-center justify-between pt-2.5 border-t border-slate-800/80">
                <span>MEM: <strong className="text-slate-200">{data.redis.used_memory}</strong></span>
                <span>CLIENTS: <strong className="text-slate-200">{data.redis.connected_clients}</strong></span>
              </div>
            </div>

            {/* Server Resources */}
            <div className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-md flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-400 border border-violet-500/20 flex items-center justify-center">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="4" width="16" height="16" rx="2" />
                      <rect x="9" y="9" width="6" height="6" />
                      <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">Host Node</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-violet-300 bg-violet-500/15 border border-violet-500/20 px-2 py-0.5 rounded-md">
                  {data.server.cpu.cores} vCPU
                </span>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-white tracking-tight">{ramPct}%</span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {data.server.memory.used_mb} / {data.server.memory.total_mb} MB
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${ramBarColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, ramPct))}%` }}
                  />
                </div>
              </div>
              <div className="text-xs font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800/80">
                <span>LOAD (1m/5m):</span>
                <strong className="text-slate-200">{data.server.cpu.load_1m} / {data.server.cpu.load_5m}</strong>
              </div>
            </div>
          </div>

          {/* Error Logs Console */}
          <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                </div>
                <div>
                  <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
                    Error Stream ({data.errors.length})
                  </h2>
                  <p className="text-[11px] font-mono text-slate-500">
                    Ring buffer: last 200 HTTP 5xx / unhandled exceptions
                  </p>
                </div>
              </div>
              {data.errors.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="px-3 py-1.5 rounded-xl text-xs font-mono font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/80 transition-colors cursor-pointer"
                >
                  Clear Buffer
                </button>
              )}
            </div>

            {data.errors.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <div className="text-sm font-mono font-medium text-slate-300">0 Errors Recorded</div>
                <div className="text-xs font-mono text-slate-500">All incoming requests are completing normally.</div>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-900/60 border-b border-slate-800 text-[11px] font-mono text-slate-400 uppercase sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-2.5 whitespace-nowrap">Timestamp</th>
                      <th className="text-left px-4 py-2.5 whitespace-nowrap">Code</th>
                      <th className="text-left px-4 py-2.5 whitespace-nowrap">Endpoint</th>
                      <th className="text-left px-4 py-2.5">Exception / Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.errors.map((err, idx) => (
                      <tr key={idx} className="hover:bg-slate-900/50 transition-colors">
                        <td className="px-4 py-2.5 text-xs font-mono text-slate-400 whitespace-nowrap">
                          {new Date(err.timestamp).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                            {err.status_code}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-slate-200 whitespace-nowrap">
                          <span className="font-bold text-cyan-400 mr-1.5">{err.method}</span>
                          {err.path}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-rose-300 break-all">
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
