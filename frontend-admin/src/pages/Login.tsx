import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { useAuthStore } from '../stores/auth'
import { login } from '../api/auth'
import client from '../api/client'
import { getPortalFromPath } from '../utils/portal'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [mfaToken, setMfaToken] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [enrollToken, setEnrollToken] = useState('')
  const [enrollInfo, setEnrollInfo] = useState<{ secret: string; otpauth_uri: string } | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [savedConfirmed, setSavedConfirmed] = useState(false)
  const [pendingAuth, setPendingAuth] = useState<{ token: string; role: string; username: string; mustChange: boolean } | null>(null)
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)

  const finishLogin = (token: string, role: string, uname: string, mustChange?: boolean) => {
    setAuth(token, role, uname)
    navigate(mustChange ? `${portal.basePath}/security` : portal.basePath)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await login(username, password)
      const data = res.data as any
      if (!portal.allowedRoles.includes(data.role)) {
        setError(`Tài khoản này không có quyền đăng nhập vào cổng ${portal.shortTitle}.`)
        return
      }
      if (data.mfa_required && data.mfa_token) {
        setMfaToken(data.mfa_token)
        return
      }
      if (data.enroll_required && data.enroll_token) {
        setEnrollToken(data.enroll_token)
        const startRes = await client.post<{ secret: string; otpauth_uri: string }>(
          '/admin/auth/2fa/enroll/start',
          {},
          { headers: { Authorization: `Bearer ${data.enroll_token}` } }
        )
        setEnrollInfo(startRes.data)
        return
      }
      finishLogin(data.access_token, data.role, data.username, data.must_change_password)
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Đăng nhập thất bại')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await client.post<any>('/admin/auth/2fa/verify', { mfa_token: mfaToken, code: otpCode })
      finishLogin(res.data.access_token, res.data.role, res.data.username, res.data.must_change_password)
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Mã xác thực không đúng')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await client.post<any>(
        '/admin/auth/2fa/enroll/confirm',
        { code: otpCode },
        { headers: { Authorization: `Bearer ${enrollToken}` } }
      )
      setRecoveryCodes(res.data.recovery_codes)
      setPendingAuth({
        token: res.data.access_token,
        role: res.data.role,
        username: res.data.username,
        mustChange: Boolean(res.data.must_change_password),
      })
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Mã xác nhận không đúng')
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

          {recoveryCodes && pendingAuth ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 font-semibold">
                Lưu lại 10 mã khôi phục này (chỉ hiển thị MỘT LẦN duy nhất):
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                {recoveryCodes.map((c) => (
                  <div key={c} className="bg-slate-50 border border-slate-200 rounded-lg py-1.5 text-center font-semibold">
                    {c}
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input type="checkbox" checked={savedConfirmed} onChange={(e) => setSavedConfirmed(e.target.checked)} />
                Tôi đã lưu các mã khôi phục này
              </label>
              <button
                type="button"
                disabled={!savedConfirmed}
                onClick={() => finishLogin(pendingAuth.token, pendingAuth.role, pendingAuth.username, pendingAuth.mustChange)}
                className={`w-full ${portal.theme.button} text-white py-2.5 rounded-xl font-semibold text-sm disabled:opacity-50`}
              >
                Tiếp tục vào hệ thống
              </button>
            </div>
          ) : enrollInfo ? (
            <form onSubmit={handleConfirmEnroll} className="space-y-4">
              <div className="text-xs text-slate-600">
                Quét mã QR bằng Google / Microsoft Authenticator hoặc nhập mã bí mật:
              </div>
              <div className="flex justify-center p-3 bg-slate-50 rounded-xl border">
                <QRCodeSVG value={enrollInfo.otpauth_uri} size={148} />
              </div>
              <code className="block px-3 py-2 rounded-lg bg-slate-100 text-xs font-mono text-center select-all break-all">
                {enrollInfo.secret}
              </code>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nhập mã 6 số để xác nhận</label>
                <input
                  type="text"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              {error && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-rose-700 text-sm">{error}</div>}
              <button type="submit" disabled={loading} className={`w-full ${portal.theme.button} text-white py-2.5 rounded-xl font-semibold text-sm disabled:opacity-50`}>
                {loading ? 'Đang xác nhận...' : 'Xác nhận bật 2FA'}
              </button>
            </form>
          ) : mfaToken ? (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mã xác thực 2FA (6 số hoặc mã khôi phục)</label>
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456 hoặc XXXXX-XXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              {error && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-rose-700 text-sm">{error}</div>}
              <button type="submit" disabled={loading} className={`w-full ${portal.theme.button} text-white py-2.5 rounded-xl font-semibold text-sm disabled:opacity-50`}>
                {loading ? 'Đang xác thực...' : 'Xác nhận'}
              </button>
            </form>
          ) : (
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
          )}
        </div>
      </div>
    </div>
  )
}
