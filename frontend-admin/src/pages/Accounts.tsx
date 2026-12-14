import { useEffect, useState } from 'react'
import client from '../api/client'
import { uiAlert, uiConfirm, uiPrompt } from '../components/UiDialog'
import { listAccounts, createAccount, updateAccount, deleteAccount } from '../api/accounts'

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Quản trị tối cao',
  admin: 'Quản trị viên',
  proctor: 'Hội đồng thi',
  room_proctor: 'Giám thị phòng',
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<any[]>([])
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState('room_proctor')
  const [msg, setMsg] = useState('')

  const load = () => listAccounts().then((r) => setAccounts(r.data)).catch(() => {})
  useEffect(() => { load() }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    try {
      await createAccount({ username, password, full_name: fullName, role })
      setUsername('')
      setPassword('')
      setFullName('')
      setMsg('✅ Đã tạo tài khoản thành công!')
      load()
    } catch (err: any) {
      setMsg('❌ ' + (err.response?.data?.detail || 'Không thể tạo tài khoản'))
    }
  }

  const handleToggleActive = async (acc: any) => {
    try {
      await updateAccount(acc.id, { is_active: !acc.is_active })
      load()
    } catch (err: any) {
      setMsg('❌ ' + (err.response?.data?.detail || 'Cập nhật thất bại'))
    }
  }

  const handleDelete = async (acc: any) => {
    if (!(await uiConfirm(`Xoá tài khoản "${acc.username}"?`))) return
    try {
      await deleteAccount(acc.id)
      load()
    } catch (err: any) {
      setMsg('❌ ' + (err.response?.data?.detail || 'Xoá thất bại'))
    }
  }

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">👤 Quản lý tài khoản</h1>

      <form onSubmit={handleCreate} className="bg-white p-5 rounded-lg shadow mb-6 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Tên đăng nhập</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="vd: giamthi11"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Mật khẩu</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="••••••"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Họ và tên</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm"
            placeholder="Nguyễn Văn A"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Vai trò</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full border rounded px-3 py-2 text-sm bg-white"
          >
            <option value="room_proctor">Giám thị phòng</option>
            <option value="proctor">Hội đồng thi</option>
            <option value="admin">Quản trị viên</option>
          </select>
        </div>
        <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700 font-medium">
          + Cấp tài khoản
        </button>
      </form>

      {msg && (
        <div className={`mb-4 px-4 py-3 rounded text-sm font-medium ${msg.startsWith('✅') ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {msg}
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3">Tên đăng nhập</th>
              <th className="text-left px-4 py-3">Họ tên</th>
              <th className="text-left px-4 py-3">Vai trò</th>
              <th className="text-left px-4 py-3">Trạng thái</th>
              <th className="text-right px-4 py-3">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc) => (
              <tr key={acc.id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-3 font-mono font-medium">{acc.username}</td>
                <td className="px-4 py-3">{acc.full_name || '-'}</td>
                <td className="px-4 py-3">
                  <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded text-xs font-medium">
                    {ROLE_LABELS[acc.role] || acc.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${acc.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {acc.is_active ? 'Hoạt động' : 'Đã khoá'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {acc.role !== 'super_admin' && (
                    <>
                      <button
                        onClick={async () => {
                          const np = await uiPrompt(`Nhập mật khẩu mới cho ${acc.username}:`, 'Nhập mật khẩu mới...')
                          if (!np || !np.trim()) return
                          await client.patch(`/admin/accounts/${acc.id}`, { password: np.trim() })
                          await uiAlert(`Đã đổi mật khẩu cho ${acc.username}`)
                        }}
                        className="text-xs px-2.5 py-1 rounded border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                      >
                        Đổi mật khẩu
                      </button>
                      <button
                        onClick={() => handleToggleActive(acc)}
                        className="text-xs px-2.5 py-1 rounded border hover:bg-gray-100"
                      >
                        {acc.is_active ? 'Khoá' : 'Mở khoá'}
                      </button>
                      <button
                        onClick={() => handleDelete(acc)}
                        className="text-xs px-2.5 py-1 rounded text-red-600 hover:bg-red-50"
                      >
                        Xoá
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
