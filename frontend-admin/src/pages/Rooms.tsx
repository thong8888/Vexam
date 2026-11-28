import { useEffect, useState } from 'react'
import { listRooms, createRoom, deleteRoom } from '../api/rooms'

export default function RoomsPage() {
  const [rooms, setRooms] = useState<any[]>([])
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(30)

  const load = () => listRooms().then((r) => setRooms(r.data))
  useEffect(() => { load() }, [])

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
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id} className="border-b hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{r.name}</td>
                <td className="px-4 py-3">{r.capacity}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => { if (confirm('Xoá?')) deleteRoom(r.id).then(load) }}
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
