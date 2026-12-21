import { useEffect, useState, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  listSessions, admitCandidate,
  assignCandidatesToSitting, startSitting, endSitting,
} from '../api/monitor'
import { listExams, listSittings } from '../api/exams'
import { listCandidates } from '../api/candidates'
import { listRooms } from '../api/rooms'

const STATUS_LABELS: Record<string, string> = {
  waiting: 'Đợi duyệt vào phòng thi',
  admitted: 'Đã duyệt vào phòng',
  active: 'Đang thi',
  paused: 'Tạm dừng',
  submitted: 'Đã nộp bài',
  expelled: 'Cấm thi',
}

const STATUS_COLORS: Record<string, string> = {
  waiting: 'bg-yellow-100 text-yellow-700',
  admitted: 'bg-blue-100 text-blue-700',
  active: 'bg-green-100 text-green-700',
  paused: 'bg-orange-100 text-orange-700',
  submitted: 'bg-gray-100 text-gray-600',
  expelled: 'bg-red-100 text-red-700',
}

export default function OrganizePage() {
  const [searchParams] = useSearchParams()
  const [exams, setExams] = useState<any[]>([])
  const [sittings, setSittings] = useState<any[]>([])
  const [selectedExamId, setSelectedExamId] = useState('')
  const [sittingId, setSittingId] = useState(searchParams.get('sitting_id') || '')

  const [sessions, setSessions] = useState<any[]>([])
  const [candidatesMap, setCandidatesMap] = useState<Record<string, any>>({})
  const [rooms, setRooms] = useState<any[]>([])
  const [selectedRooms, setSelectedRooms] = useState<string[]>([])
  const [assigning, setAssigning] = useState(false)
  const [msg, setMsg] = useState('')
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    listExams().then((r) => {
      const activeExams = r.data.filter((ex: any) => ex.status !== 'closed')
      setExams(activeExams)
      if (activeExams.length > 0 && !selectedExamId) {
        setSelectedExamId(activeExams[0].id)
      }
    }).catch(() => {})

    listCandidates().then((r) => {
      const map: Record<string, any> = {}
      for (const c of r.data) map[c.id] = c
      setCandidatesMap(map)
    }).catch(() => {})

    listRooms().then((r) => setRooms(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedExamId) return
    listSittings(selectedExamId).then((r) => {
      setSittings(r.data)
      if (r.data.length > 0 && !sittingId) {
        setSittingId(r.data[0].id)
      }
    }).catch(() => {})
  }, [selectedExamId])

  const doLoadSessions = (sid: string, rooms: string[]) => {
    const roomParam = rooms.length === 1 ? rooms[0] : undefined
    listSessions(sid || undefined, roomParam).then((r) => setSessions(r.data)).catch(() => {})
  }

  const loadSessions = () => doLoadSessions(sittingId, selectedRooms)

  useEffect(() => {
    doLoadSessions(sittingId, selectedRooms)
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => doLoadSessions(sittingId, selectedRooms), 15000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [sittingId, selectedRooms])

  const toggleRoom = (roomName: string) => {
    setSelectedRooms((prev) =>
      prev.includes(roomName) ? prev.filter((r) => r !== roomName) : [...prev, roomName]
    )
  }

  const handleAssign = async () => {
    if (!sittingId) return
    setAssigning(true)
    setMsg('')
    try {
      const res = await assignCandidatesToSitting(
        sittingId,
        selectedRooms.length > 0 ? selectedRooms : undefined,
      )
      const created = res.data?.created ?? 0
      const skipped = res.data?.skipped ?? 0
      setMsg(`Đã tạo ${created} phiên thi${selectedRooms.length > 0 ? ` (${selectedRooms.join(', ')})` : ' (tất cả phòng)'} — bỏ qua ${skipped}.`)
      loadSessions()
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Tạo phiên thi thất bại')
    } finally {
      setAssigning(false)
    }
  }

  const handleSittingControl = async (action: 'start' | 'end') => {
    if (!sittingId) return
    setMsg('')
    try {
      if (action === 'start') await startSitting(sittingId)
      else await endSitting(sittingId)
      setMsg(action === 'start' ? 'Ca thi đã bắt đầu!' : 'Ca thi đã kết thúc!')
      if (selectedExamId) listSittings(selectedExamId).then((r) => setSittings(r.data))
      loadSessions()
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Thao tác thất bại')
    }
  }

  const handleAdmit = (id: string) => admitCandidate(id).then(loadSessions)
  const currentSitting = sittings.find((s) => s.id === sittingId)
  const visibleSessions = selectedRooms.length > 0
    ? sessions.filter((s) => {
        const cand = candidatesMap[s.candidate_id]
        return cand?.room_name && selectedRooms.includes(cand.room_name)
      })
    : sessions

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tổ chức thi</h1>
          <p className="text-sm text-slate-500 mt-0.5">Phân bổ thí sinh vào ca thi và điều khiển bắt đầu / kết thúc ca thi</p>
        </div>
        <button onClick={loadSessions} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs transition-colors self-start">
          ↻ Làm mới
        </button>
      </div>

      <div className="bg-white border border-slate-200/80 p-5 rounded-2xl shadow-xs flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Kỳ thi:</label>
          <select
            value={selectedExamId}
            onChange={(e) => { setSelectedExamId(e.target.value); setSittingId('') }}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white min-w-[200px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">-- Chọn kỳ thi --</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>{ex.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Ca thi:</label>
          <select
            value={sittingId}
            onChange={(e) => setSittingId(e.target.value)}
            className="border rounded px-3 py-2 text-sm bg-white min-w-[200px]"
          >
            <option value="">-- Tất cả ca thi --</option>
            {sittings.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
            ))}
          </select>
        </div>

        {sittingId && (
          <div className="w-full flex flex-wrap items-center gap-3 pt-2 border-t mt-1">
            {rooms.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-gray-600">Chọn phòng (để trống = tất cả):</span>
                {rooms.map((r) => (
                  <label
                    key={r.id}
                    className={`cursor-pointer px-2.5 py-1 rounded border text-xs select-none ${
                      selectedRooms.includes(r.name)
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={selectedRooms.includes(r.name)}
                      onChange={() => toggleRoom(r.name)}
                    />
                    {r.name}
                  </label>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={assigning}
              onClick={handleAssign}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs disabled:opacity-50 transition-all cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <line x1="19" x2="19" y1="8" y2="14" />
                <line x1="22" x2="16" y1="11" y2="11" />
              </svg>
              {assigning ? 'Đang phân phòng...' : 'Tạo phiên thi theo phòng'}
            </button>

            {currentSitting?.status === 'pending' && (
              <button
                type="button"
                onClick={() => handleSittingControl('start')}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8V4z" /></svg>
                Bắt đầu ca thi
              </button>
            )}
            {currentSitting?.status === 'running' && (
              <button
                type="button"
                onClick={() => handleSittingControl('end')}
                className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                Kết thúc ca thi
              </button>
            )}
          </div>
        )}

        {msg && <span className="text-sm text-indigo-700 font-medium">{msg}</span>}
      </div>

      {(() => {
        let transferLogs: any[] = []
        try {
          transferLogs = JSON.parse(localStorage.getItem('vexam_room_transfer_logs') || '[]')
        } catch {}
        if (transferLogs.length === 0) return null
        return (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4 text-xs text-amber-900">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-sm">Thông báo điều chuyển phòng gần đây ({transferLogs.length})</span>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('vexam_room_transfer_logs')
                  loadSessions()
                }}
                className="text-amber-700 hover:underline font-medium cursor-pointer"
              >
                Xóa thông báo
              </button>
            </div>
            <ul className="space-y-1 max-h-28 overflow-y-auto">
              {transferLogs.slice(0, 8).map((log: any, idx: number) => (
                <li key={idx}>
                  <span className="font-mono text-amber-700">[{log.time}]</span>{' '}
                  <strong>{log.name}</strong> ({log.cccd}): {log.from} → <strong>{log.to}</strong>{' '}
                  <span className="text-amber-800">— Lý do: {log.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })()}

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3">Phiên</th>
              <th className="text-left px-4 py-3">Thí sinh</th>
              <th className="text-left px-4 py-3">CCCD</th>
              <th className="text-left px-4 py-3">Phòng</th>
              <th className="text-left px-4 py-3">Ghế</th>
              <th className="text-left px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Duyệt vào phòng</th>
            </tr>
          </thead>
          <tbody>
            {visibleSessions.map((s) => {
              const cand = candidatesMap[s.candidate_id]
              return (
                <tr key={s.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{s.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 font-medium">{cand?.full_name || s.candidate_id?.slice(0, 8)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{cand?.cccd || '-'}</td>
                  <td className="px-4 py-3">
                    {cand?.room_name ? (
                      <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded text-xs font-medium">
                        {cand.room_name}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="px-4 py-3">{s.seat_label || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs ${STATUS_COLORS[s.status] || ''}`}>
                      {STATUS_LABELS[s.status] || s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {s.status === 'waiting' && (
                      <button onClick={() => handleAdmit(s.id)}
                        className="bg-blue-600 text-white px-2.5 py-1 rounded text-xs hover:bg-blue-700">Cho vào phòng</button>
                    )}
                  </td>
                </tr>
              )
            })}
            {visibleSessions.length === 0 && (
              <tr><td colSpan={7} className="text-center py-8 text-gray-400">Chưa có phiên thi nào</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
