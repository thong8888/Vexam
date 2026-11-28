import { useEffect, useState } from 'react'
import { getLicense, setLicense } from '../api/license'

export default function LicensePage() {
  const [info, setInfo] = useState<any>(null)
  const [key, setKey] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    getLicense().then((r) => setInfo(r.data)).catch(() => {})
  }, [])

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true); setMsg('')
    try {
      const r = await setLicense(key)
      setInfo(r.data)
      setMsg(r.data.is_valid ? '✅ Kích hoạt thành công!' : '❌ Giấy phép không hợp lệ')
    } catch {
      setMsg('❌ Lỗi khi kích hoạt')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-lg">
      <h1 className="text-2xl font-bold mb-6">Giấy phép hệ thống</h1>

      {info && (
        <div className={`mb-6 p-4 rounded-lg border ${info.is_valid ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'}`}>
          <div className="font-semibold mb-2">
            {info.is_valid ? '✅ Đã kích hoạt' : info.is_trial ? '⏳ Đang dùng thử' : '❌ Chưa kích hoạt'}
          </div>
          {info.licensed_to && <div>Cấp phép cho: <strong>{info.licensed_to}</strong></div>}
          {info.expires_at && <div>Hết hạn: {new Date(info.expires_at).toLocaleDateString('vi-VN')}</div>}
          {info.is_trial && info.trial_expires_at && (
            <div className="text-sm text-gray-600 mt-1">
              Dùng thử đến: {new Date(info.trial_expires_at).toLocaleDateString('vi-VN')}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleActivate} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Nhập license key</label>
          <textarea
            value={key}
            onChange={(e) => setKey(e.target.value)}
            rows={4}
            placeholder="VEXAM-..."
            className="w-full border rounded px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>
        {msg && <p className={`text-sm ${msg.startsWith('✅') ? 'text-green-600' : 'text-red-600'}`}>{msg}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50">
          {loading ? 'Đang kích hoạt...' : 'Kích hoạt'}
        </button>
      </form>
    </div>
  )
}
