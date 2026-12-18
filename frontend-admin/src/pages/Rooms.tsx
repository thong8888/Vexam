import { useEffect, useState } from 'react'
import client from '../api/client'
import { listRooms, createRoom, updateRoom, deleteRoom } from '../api/rooms'
import { uiAlert, uiConfirm } from '../components/UiDialog'

export default function RoomsPage() {
  const [rooms, setRooms] = useState<any[]>([])
  const [proctors, setProctors] = useState<any[]>([])
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(30)
  const [loading, setLoading] = useState(true)

  const load = () => listRooms().then((r) => setRooms(r.data)).finally(() => setLoading(false))
  useEffect(() => {
    load()
    client
      .get('/admin/accounts')
      .then((r) => setProctors((r.data || []).filter((a: any) => a.role === 'room_proctor' || a.role === 'proctor')))
      .catch(() => {})
  }, [])

  const handleAssignProctor = async (roomId: string, proctorId: string) => {
    await updateRoom(roomId, { proctor_id: proctorId || null })
    load()
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    await createRoom({ name, capacity })
    setName(''); setCapacity(30); load()
  }

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý Phòng thi</h1>
        <p className="text-sm text-slate-500 mt-0.5">Tạo phòng thi, thiết lập sức chứa và phân công giám thị coi thi</p>
      </div>

      <form onSubmit={handleCreate} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row gap-4 sm:items-end">
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Tên phòng thi *</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Phòng 101"
            required
            className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <div className="w-full sm:w-36">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Sức chứa</label>
          <input
            type="number"
            value={capacity}
            onChange={(e) => setCapacity(+e.target.value)}
            min={1}
            className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
        <button type="submit" className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl hover:bg-indigo-700 text-sm font-medium shadow-sm shadow-indigo-600/20 transition-colors shrink-0">
          + Thêm phòng
        </button>
      </form>

      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="text-left px-5 py-3">Phòng</th>
                  <th className="text-left px-5 py-3">Sức chứa</th>
                  <th className="text-left px-5 py-3">Phân công giám thị</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{r.name}</td>
                    <td className="px-5 py-3.5">
                      <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full text-xs font-medium">
                        {r.capacity} chỗ
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={r.proctor_id || ''}
                        onChange={(e) => handleAssignProctor(r.id, e.target.value)}
                        className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      >
                        <option value="">-- Chưa phân công --</option>
                        {proctors.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name} ({p.username})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={async () => {
                          if (await uiConfirm(`Xoá phòng "${r.name}"?`)) {
                            await deleteRoom(r.id)
                            load()
                            await uiAlert('Đã xoá phòng thi thành công!')
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-medium transition-colors"
                      >
                        Xoá
                      </button>
                    </td>
                  </tr>
                ))}
                {rooms.length === 0 && (
                  <tr><td colSpan={4} className="text-center py-10 text-slate-400">Chưa có phòng nào</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
