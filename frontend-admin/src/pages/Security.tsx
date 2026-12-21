import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import client from '../api/client'
import { useAuthStore } from '../stores/auth'
import { uiAlert } from '../components/UiDialog'

interface MeInfo {
  id: string
  username: string
  full_name: string
  role: string
  totp_enabled: boolean
  mfa_required: boolean
  must_change_password: boolean
}

function getPasswordStrength(pw: string): { label: string; color: string; pct: number } {
  if (!pw) return { label: '', color: 'bg-slate-200', pct: 0 }
  let score = 0
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  if (score <= 1) return { label: 'Yếu', color: 'bg-rose-500', pct: 25 }
  if (score === 2) return { label: 'Trung bình', color: 'bg-amber-500', pct: 55 }
  if (score === 3) return { label: 'Khá mạnh', color: 'bg-sky-500', pct: 80 }
  return { label: 'Rất mạnh', color: 'bg-emerald-500', pct: 100 }
}

function downloadRecoveryTxt(username: string, codes: string[]) {
  const content = `vExam - Ma khoi phuc 2FA (${username})\nLuu giu an toan, moi ma chi dung duoc 1 lan:\n\n${codes.join('\n')}\n`
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vexam-recovery-codes-${username}.txt`
  a.click()
  URL.revokeObjectURL(url)
}

export default function SecurityPage() {
  const qc = useQueryClient()
  const { setAuth, username, role } = useAuthStore()

  const { data: me, refetch: refetchMe } = useQuery<MeInfo>({
    queryKey: ['auth-me'],
    queryFn: async ({ signal }) => (await client.get<MeInfo>('/admin/auth/me', { signal })).data,
  })

  const [curPw, setCurPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  const [enrollData, setEnrollData] = useState<{ secret: string; otpauth_uri: string } | null>(null)
  const [enrolling, setEnrolling] = useState(false)
  const [enrollCode, setEnrollCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [savedConfirmed, setSavedConfirmed] = useState(false)
  const [enrollPw, setEnrollPw] = useState('')

  const strength = getPasswordStrength(newPw)

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPw !== confirmPw) {
      await uiAlert('Mật khẩu mới và nhập lại không khớp.')
      return
    }
    setSavingPw(true)
    try {
      const res = await client.post<{ ok: boolean; access_token: string }>('/admin/auth/password/change', {
        current_password: curPw,
        new_password: newPw,
        code: otpCode || undefined,
      })
      if (res.data?.access_token) {
        setAuth(res.data.access_token, role || me?.role || 'admin', username || me?.username || 'admin')
      }
      setCurPw('')
      setNewPw('')
      setConfirmPw('')
      setOtpCode('')
      qc.invalidateQueries({ queryKey: ['auth-me'] })
      await uiAlert('Đổi mật khẩu thành công! Các phiên đăng nhập cũ đã bị đăng xuất.')
    } catch (err: any) {
      await uiAlert(err?.response?.data?.detail || err?.message || 'Không thể đổi mật khẩu')
    } finally {
      setSavingPw(false)
    }
  }

  const handleStartEnroll = async () => {
    if (enrolling) return
    setEnrolling(true)
    try {
      const res = await client.post<{ secret: string; otpauth_uri: string }>('/admin/auth/2fa/enroll/start', {
        current_password: enrollPw,
      })
      setEnrollData(res.data)
      setEnrollPw('')
    } catch (err: any) {
      await uiAlert(err?.response?.data?.detail || err?.message || 'Không thể khởi tạo 2FA')
    } finally {
      setEnrolling(false)
    }
  }

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await client.post<{ ok: boolean; recovery_codes: string[] }>('/admin/auth/2fa/enroll/confirm', {
        code: enrollCode,
      })
      setEnrollData(null)
      setEnrollCode('')
      setRecoveryCodes(res.data.recovery_codes)
      setSavedConfirmed(false)
      await refetchMe()
    } catch (err: any) {
      await uiAlert(err?.response?.data?.detail || err?.message || 'Mã xác nhận không đúng')
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bảo mật tài khoản</h1>
        <p className="text-sm text-slate-500 mt-0.5">Quản lý mật khẩu và xác thực 2 bước (2FA TOTP)</p>
      </div>

      {me?.must_change_password && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-2xl text-sm font-medium">
          Tài khoản của bạn đang dùng mật khẩu mặc định hoặc vừa được đặt lại. Vui lòng đổi mật khẩu mới ngay.
        </div>
      )}

      {/* Đổi mật khẩu */}
      <form onSubmit={handleChangePassword} className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Đổi mật khẩu</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Mật khẩu hiện tại *</label>
            <input
              type="password"
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full px-3.5 py-2 text-sm"
            />
          </div>
          {me?.totp_enabled && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Mã 2FA (6 số hoặc mã khôi phục) *</label>
              <input
                type="text"
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Mật khẩu mới (12–64 ký tự) *</label>
            <input
              type="password"
              required
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full px-3.5 py-2 text-sm"
            />
            {newPw && (
              <div className="mt-2 space-y-1">
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full ${strength.color} transition-all`} style={{ width: `${strength.pct}%` }} />
                </div>
                <div className="text-[11px] text-slate-500">Độ mạnh: <strong>{strength.label}</strong></div>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Nhập lại mật khẩu mới *</label>
            <input
              type="password"
              required
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPw}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
        >
          {savingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
        </button>
      </form>

      {/* Trạng thái 2FA */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Xác thực 2 bước (TOTP)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {me?.mfa_required ? 'Vai trò của bạn bắt buộc bật 2FA.' : 'Tăng cường bảo mật bằng ứng dụng Authenticator.'}
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
            me?.totp_enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
          }`}>
            {me?.totp_enabled ? '● Đã bật 2FA' : 'Chưa bật 2FA'}
          </span>
        </div>

        {!me?.totp_enabled && !enrollData && (
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nhập mật khẩu hiện tại để bật 2FA</label>
              <input
                type="password"
                value={enrollPw}
                onChange={(e) => setEnrollPw(e.target.value)}
                className="w-full px-3.5 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={enrolling}
              onClick={handleStartEnroll}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {enrolling ? 'Đang khởi tạo...' : 'Thiết lập 2FA'}
            </button>
          </div>
        )}

        {enrollData && (
          <form onSubmit={handleConfirmEnroll} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="p-3 bg-white rounded-xl border">
                <QRCodeSVG value={enrollData.otpauth_uri} size={156} />
              </div>
              <div className="space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">1. Quét mã QR bằng Google / Microsoft Authenticator</p>
                <p>Hoặc nhập thủ công mã bí mật:</p>
                <code className="block px-3 py-2 rounded-lg bg-white border font-mono text-xs select-all break-all">
                  {enrollData.secret}
                </code>
                <p className="font-semibold text-slate-800 pt-1">2. Nhập mã 6 số từ ứng dụng để xác nhận:</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    value={enrollCode}
                    onChange={(e) => setEnrollCode(e.target.value)}
                    placeholder="000000"
                    className="w-36 px-3 py-2 text-sm font-mono"
                  />
                  <button type="submit" className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                    Xác nhận bật
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {recoveryCodes && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
            <div className="text-sm font-bold text-amber-900">Lưu lại 10 mã khôi phục này (chỉ hiển thị MỘT LẦN)</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs">
              {recoveryCodes.map((c) => (
                <div key={c} className="bg-white px-2.5 py-1.5 rounded border border-amber-200 text-center font-semibold">
                  {c}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => downloadRecoveryTxt(me?.username || 'admin', recoveryCodes)}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
              >
                Tải file .txt
              </button>
              <label className="flex items-center gap-2 text-xs font-medium text-amber-900 cursor-pointer">
                <input type="checkbox" checked={savedConfirmed} onChange={(e) => setSavedConfirmed(e.target.checked)} />
                Tôi đã lưu các mã này
              </label>
              {savedConfirmed && (
                <button
                  type="button"
                  onClick={() => setRecoveryCodes(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
