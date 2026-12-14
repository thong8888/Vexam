import { useEffect, useState } from 'react'
import client from '../api/client'
import { listRooms, createRoom, updateRoom, deleteRoom } from '../api/rooms'
import { uiAlert, uiConfirm } from '../components/UiDialog'

export default function RoomsPage() {
  const [rooms, setRooms] = useState<any[]>([])
  const [proctors, setProctors] = useState<any[]>([])
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(30)

  const load = () => listRooms().then((r) => setRooms(r.data))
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
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Quản lý Phòng thi</h1>

      <form onSubmit={handleCreate} className="mb-6 flex gap-3">
        <input value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Tên phòng" required className="border rounded px-3 py-2 flex-1" />
        <input type="number" value={capacity} onChange={(e) => setCapacity(+e.target.value)}
          placeholder="Sức chứa" min={1} className="border rounded px-3 py-2 w-32" />
        <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">+ Thêm</button>
      </form>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3">Phòng</th>
              <th className="text-left px-4 py-3">Sức chứa</th>
              <th className="text-left px-4 py-3">Phân công giám thị</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3">{r.capacity}</td>
                <td className="px-4 py-3">
                  <select
                    value={r.proctor_id || ''}
                    onChange={(e) => handleAssignProctor(r.id, e.target.value)}
                    className="border rounded px-2 py-1 text-xs bg-white"
                  >
                    <option value="">-- Chưa phân công --</option>
                    {proctors.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.username})
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={async () => { if (await uiConfirm(`Xoá phòng "${r.name}"?`)) { await deleteRoom(r.id); load(); await uiAlert('Đã xoá phòng thi thành công!') } }}
                    className="text-red-500 hover:text-red-700 text-xs">Xoá</button>
                </td>
              </tr>
            ))}
            {rooms.length === 0 && (
              <tr><td colSpan={3} className="text-center py-8 text-gray-400">Chưa có phòng nào</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
