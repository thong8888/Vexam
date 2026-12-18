import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/auth'
import { login } from '../api/auth'
import { getPortalFromPath } from '../utils/portal'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await login(username, password)
      if (!portal.allowedRoles.includes(res.data.role)) {
        setError(`Tài khoản này không có quyền đăng nhập vào cổng ${portal.shortTitle}.`)
        return
      }
      setAuth(res.data.access_token, res.data.role, res.data.username)
      navigate(portal.basePath)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Đăng nhập thất bại')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-slate-950 px-4 py-8">
      {/* Ambient background glow */}
      <div className={`pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full ${portal.theme.glowTop} blur-3xl`} />
      <div className={`pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full ${portal.theme.glowBottom} blur-3xl`} />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
        {/* Left branding */}
        <div className={`hidden md:flex flex-col justify-between p-10 bg-gradient-to-br ${portal.theme.panelGradient} text-white`}>
          <div>
            <div className="inline-flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center font-bold text-lg border border-white/20">
                vE
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight">vExam</div>
                <div className={`text-xs ${portal.theme.subText}`}>{portal.title}</div>
              </div>
            </div>
            <h2 className="text-2xl font-bold leading-snug mb-3">
              {portal.shortTitle}
            </h2>
            <p className={`text-sm ${portal.theme.subText} leading-relaxed`}>
              Hệ thống quản lý, tổ chức kỳ thi và giám sát phòng thi trực tuyến tập trung.
            </p>
          </div>

          <div className={`space-y-2 text-xs ${portal.theme.subText} bg-white/10 rounded-2xl p-4 border border-white/10`}>
            <div className="font-semibold text-white">Bảo mật phiên đăng nhập</div>
            <p className="leading-relaxed">
              Mỗi cổng ({portal.basePath.replace('/', '')}) quản lý phiên đăng nhập độc lập. Vui lòng đăng xuất sau khi hoàn thành công việc.
            </p>
          </div>
        </div>

        {/* Right login form */}
        <div className="bg-white p-8 sm:p-10 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-3 mb-6">
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${portal.theme.badge} flex items-center justify-center text-white font-bold shadow`}>
              vE
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">{portal.shortTitle}</div>
              <div className="text-xs text-slate-500">{portal.title}</div>
            </div>
          </div>

          <div className={`inline-flex items-center gap-2 self-start px-3 py-1 rounded-full border text-xs font-bold uppercase tracking-wider mb-3 ${portal.theme.pill}`}>
            <span className="w-2 h-2 rounded-full bg-current" />
            Cổng {portal.roleLabel}
          </div>
          <h1 className="hidden md:block text-2xl font-bold text-slate-900 tracking-tight">Đăng nhập {portal.roleLabel}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">{portal.title}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tên đăng nhập</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên đăng nhập..."
                className={`w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 ${portal.theme.ring} transition-all`}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mật khẩu</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 ${portal.theme.ring} transition-all`}
                required
              />
            </div>
            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-rose-700 text-sm">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className={`w-full ${portal.theme.button} text-white py-2.5 rounded-xl font-semibold text-sm active:scale-[0.99] transition-all shadow-sm disabled:opacity-50`}
            >
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
