import { useEffect, useState, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { listSessions, admitCandidate, expelCandidate, deductCandidate, startSitting, pauseSitting, resumeSitting, extendSitting, endSitting, getShowScore, setShowScore, gradeSession } from '../api/monitor'
import { uiAlert, uiConfirm, uiPrompt } from '../components/UiDialog'
import StrokeCheckbox from '../components/StrokeCheckbox'
import client from '../api/client'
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
  waiting: 'bg-amber-50 text-amber-700 border border-amber-200/80',
  admitted: 'bg-sky-50 text-sky-700 border border-sky-200/80',
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
  paused: 'bg-orange-50 text-orange-700 border border-orange-200/80',
  submitted: 'bg-slate-100 text-slate-600 border border-slate-200/80',
  expelled: 'bg-rose-50 text-rose-700 border border-rose-200/80',
}

export default function MonitorPage() {
  const [searchParams] = useSearchParams()
  const [exams, setExams] = useState<any[]>([])
  const [sittings, setSittings] = useState<any[]>([])
  const [selectedExamId, setSelectedExamId] = useState('')
  const [sittingId, setSittingId] = useState(searchParams.get('sitting_id') || '')

  const [sessions, setSessions] = useState<any[]>([])
  const [candidatesMap, setCandidatesMap] = useState<Record<string, any>>({})
  const [rooms, setRooms] = useState<any[]>([])
  const [selectedRoom, setSelectedRoom] = useState('')
  const [extendMinutes, setExtendMinutes] = useState(5)
  const [controlMsg, setControlMsg] = useState('')
  const [showScore, setShowScoreState] = useState(false)
  const [auditLogs, setAuditLogs] = useState<string[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [viewingSession, setViewingSession] = useState<any>(null)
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

  const loadSessions = () => {
    return listSessions(sittingId || undefined, selectedRoom || undefined).then((r) => setSessions(r.data)).catch(() => {})
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.allSettled([
        loadSessions(),
        selectedExamId ? listSittings(selectedExamId).then((r) => setSittings(r.data)) : Promise.resolve(),
        listCandidates().then((r) => {
          const map: Record<string, any> = {}
          for (const c of r.data) map[c.id] = c
          setCandidatesMap(map)
        }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadSessions()
    getShowScore().then((r) => setShowScoreState(!!r.data?.show_score)).catch(() => {})
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(loadSessions, 10000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [sittingId, selectedRoom])

  const handleExpel = async (id: string, name: string) => {
    const reason = await uiPrompt(`Nhập lý do cấm thi đối với ${name} (bắt buộc):`, 'Ví dụ: Mang tài liệu / chuyển tab nhiều lần')
    if (!reason || !reason.trim()) return
    expelCandidate(id, reason.trim()).then(loadSessions)
  }

  const handleDeduct = async (id: string, name: string) => {
    const ptsRaw = await uiPrompt(`Nhập số điểm muốn trừ đối với ${name} (ví dụ: 1 hoặc 0.5):`, '0.5')
    if (!ptsRaw) return
    const pts = parseFloat(ptsRaw)
    if (isNaN(pts) || pts <= 0) return uiAlert('Số điểm trừ phải lớn hơn 0')
    const reason = await uiPrompt(`Nhập lý do trừ ${pts} điểm (bắt buộc):`, 'Ví dụ: Nhắc nhở chuyển tab')
    if (!reason || !reason.trim()) return
    await deductCandidate(id, pts, reason.trim())
    loadSessions()
  }

  const refreshSittings = () => {
    if (selectedExamId) listSittings(selectedExamId).then((r) => setSittings(r.data)).catch(() => {})
  }

  const handleStart = async () => {
    if (!sittingId) return
    try {
      await startSitting(sittingId)
      setControlMsg('▶ Đã bắt đầu ca thi (đã thông báo Hội đồng thi)')
      loadSessions()
    } catch (e: any) {
      setControlMsg(e?.response?.data?.detail || 'Không thể bắt đầu ca thi')
    }
  }

  const handlePause = async () => {
    if (!sittingId) return
    setControlMsg('')
    try {
      await pauseSitting(sittingId)
      setControlMsg('⏸ Đã tạm dừng ca thi!')
      refreshSittings()
    } catch (err: any) {
      setControlMsg('❌ ' + (err.response?.data?.detail || 'Không thể tạm dừng'))
    }
  }

  const handleResume = async () => {
    if (!sittingId) return
    setControlMsg('')
    try {
      await resumeSitting(sittingId)
      setControlMsg('▶ Đã tiếp tục ca thi!')
      refreshSittings()
    } catch (err: any) {
      setControlMsg('❌ ' + (err.response?.data?.detail || 'Không thể tiếp tục'))
    }
  }

  const handleBulkAdmit = async () => {
    await Promise.all(selectedIds.map((id) => admitCandidate(id).catch(() => {})))
    setSelectedIds([])
    loadSessions()
  }

  const handleBulkExpel = async () => {
    const reason = await uiPrompt(`Nhập lý do cấm thi cho ${selectedIds.length} thí sinh đã chọn (bắt buộc):`)
    if (!reason || !reason.trim()) return
    await Promise.all(selectedIds.map((id) => expelCandidate(id, reason.trim()).catch(() => {})))
    setSelectedIds([])
    loadSessions()
  }

  const handleEndSitting = async () => {
    if (!sittingId) return
    if (!(await uiConfirm('Xác nhận kết thúc ca thi này? Thí sinh sẽ không thể tiếp tục làm bài.'))) return
    setControlMsg('')
    try {
      await endSitting(sittingId)
      setControlMsg('⏹ Đã kết thúc ca thi!')
      refreshSittings()
      loadSessions()
    } catch (err: any) {
      setControlMsg('❌ ' + (err.response?.data?.detail || 'Không thể kết thúc ca thi'))
    }
  }

  const handleExtend = async () => {
    if (!sittingId || extendMinutes < 1) return
    setControlMsg('')
    try {
      const res = await extendSitting(sittingId, extendMinutes)
      setControlMsg(`⏱ Đã bù thêm ${extendMinutes} phút (Tổng: ${res.data.duration_minutes} phút)`)
      refreshSittings()
    } catch (err: any) {
      setControlMsg('❌ ' + (err.response?.data?.detail || 'Không thể bù giờ'))
    }
  }

  const currentSitting = sittings.find((s) => s.id === sittingId)

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Giám sát Làm bài</h1>
          <p className="text-xs text-gray-500 mt-1">Theo dõi thí sinh đang làm bài và xử lý vi phạm (khoá bài / cấm thi)</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const next = !showScore
              await setShowScore(next)
              setShowScoreState(next)
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              showScore
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
            }`}
          >
            {showScore ? '👁️ Hiện điểm thí sinh: BẬT' : '🙈 Hiện điểm thí sinh: TẮT'}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs transition-colors disabled:opacity-50"
          >
            {refreshing ? 'Đang làm mới...' : '↻ Làm mới'}
          </button>
        </div>
      </div>

      <div className="mb-6 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-xs flex flex-wrap items-center gap-4">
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
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white min-w-[200px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">-- Tất cả ca thi --</option>
            {sittings.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Phòng:</label>
          <select
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white min-w-[160px] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">-- Tất cả phòng --</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.name}>{r.name}</option>
            ))}
          </select>
        </div>

        {sittingId && (
          <div className="w-full flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 mt-1">
            {currentSitting?.status === 'running' && (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
                Tạm dừng bài thi
              </button>
            )}
            {currentSitting?.status === 'paused' && (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8V4z" /></svg>
                Tiếp tục bài thi
              </button>
            )}
            {currentSitting?.status === 'ended' ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                Ca thi đã kết thúc
              </span>
            ) : (
              <>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-0.5 shadow-xs">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={extendMinutes}
                    onChange={(e) => setExtendMinutes(parseInt(e.target.value, 10) || 5)}
                    className="w-14 bg-transparent px-2 py-1.5 text-xs font-semibold text-slate-700 text-center focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleExtend}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></svg>
                    Bù giờ (+phút)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8V4z" /></svg>
                  Bắt đầu ca thi
                </button>
                <button
                  type="button"
                  onClick={handleEndSitting}
                  className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                  Kết thúc ca thi
                </button>
              </>
            )}
            {controlMsg && <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg">{controlMsg}</span>}
          </div>
        )}
      </div>

      {auditLogs.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-xs text-amber-900">
          <div className="font-semibold mb-1">🔔 Thông báo thao tác phòng thi gần đây:</div>
          <ul className="space-y-0.5 max-h-24 overflow-y-auto">
            {auditLogs.slice(0, 5).map((log, i) => <li key={i}>{log}</li>)}
          </ul>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-2xl p-3 mb-4 flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-indigo-900 px-1">Đã chọn {selectedIds.length} thí sinh:</span>
          <button
            type="button"
            onClick={handleBulkAdmit}
            className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            Duyệt vào phòng
          </button>
          <button
            type="button"
            onClick={handleBulkExpel}
            className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>
            Khóa bài / Cấm thi
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2 py-1 rounded-lg hover:bg-white/60 transition-colors ml-auto cursor-pointer"
          >
            Bỏ chọn
          </button>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-3 py-3 w-8">
                <StrokeCheckbox
                  checked={sessions.length > 0 && selectedIds.length === sessions.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? sessions.map((s) => s.id) : [])}
                />
              </th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Phiên</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Thí sinh</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">CCCD</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Kỳ thi / Ca thi</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Phòng</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Ghế</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Trạng thái</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Rời tab</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Điểm</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Nộp bài</th>
              <th className="text-left px-3 py-3 whitespace-nowrap">Bài làm</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Xử lý vi phạm</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s, idx) => {
              const cand = candidatesMap[s.candidate_id]
              const displayName = s.candidate_name || cand?.full_name || s.candidate_id?.slice(0, 8)
              const displayCccd = s.cccd || cand?.cccd || '-'
              const displayRoom = s.room_name || cand?.room_name
              const displaySeat = s.seat_label || s.seat_number || cand?.seat_number || `Ghế ${idx + 1}`
              return (
                <tr key={s.id} className="border-b hover:bg-gray-50">
                  <td className="px-3 py-3">
                    <StrokeCheckbox
                      checked={selectedIds.includes(s.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                        )
                      }
                    />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{s.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 font-medium">{displayName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{displayCccd}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-gray-800">{s.exam_name || '-'}</div>
                    <div className="text-gray-500">
                      {s.sitting_name || '-'} · {s.sitting_status === 'ended' ? 'Đã kết thúc' : s.sitting_status === 'running' ? 'Đang thi' : (s.sitting_status || '')}
                      {s.created_at ? ` · ${new Date(s.created_at).toLocaleDateString('vi-VN')}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {displayRoom ? (
                      <span className="inline-block whitespace-nowrap bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md text-xs font-medium">
                        {displayRoom}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{displaySeat}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-medium ${STATUS_COLORS[s.status] || ''}`}>
                        {STATUS_LABELS[s.status] || s.status}
                      </span>
                      {s.status === 'expelled' && s.expel_reason && (
                        <span className="text-[11px] text-red-600 leading-tight max-w-[160px] break-words">
                          Lý do: {s.expel_reason}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {s.tab_switches > 0 ? (
                      <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700">
                        ⚠ {s.tab_switches} lần
                      </span>
                    ) : (
                      <span className="text-gray-400 text-xs">0</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{s.score ?? '-'}</span>
                      {s.penalty_points > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80 leading-tight">
                          <span className="font-semibold">−{s.penalty_points}đ</span>
                          {s.penalty_reason && <span className="text-amber-700">({s.penalty_reason})</span>}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {s.submit_at ? new Date(s.submit_at).toLocaleTimeString('vi-VN') : '-'}
                  </td>
                  <td className="px-3 py-3">
                    {['active', 'paused', 'submitted'].includes(s.status) ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await client.get(`/admin/monitor/sessions/${s.id}/answers`)
                            setViewingSession({ ...s, displayName, items: res.data?.items || [] })
                          } catch {
                            await uiAlert('Không thể tải bài làm của thí sinh')
                          }
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-xl bg-indigo-50/80 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200/80 hover:border-indigo-600 text-xs font-semibold transition-all shadow-xs"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                        Xem bài làm
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 whitespace-nowrap">Chưa có</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {s.sitting_status !== 'ended' && s.status === 'waiting' && (
                        <button
                          onClick={() => admitCandidate(s.id).then(loadSessions)}
                          className="bg-emerald-600 text-white px-2.5 py-1.5 rounded-lg text-xs hover:bg-emerald-700 font-medium transition-colors"
                        >
                          ✓ Duyệt
                        </button>
                      )}
                      {s.status === 'submitted' && (
                        <button
                          onClick={async () => {
                            const val = await uiPrompt(`Nhập tổng điểm cho ${displayName} (hiện tại: ${s.score ?? 0}):`, String(s.score ?? 0))
                            if (!val) return
                            const num = parseFloat(val)
                            if (isNaN(num) || num < 0) return uiAlert('Điểm không hợp lệ')
                            await gradeSession(s.id, num)
                            loadSessions()
                          }}
                          className="bg-indigo-600 text-white px-2.5 py-1.5 rounded-lg text-xs hover:bg-indigo-700 font-medium transition-colors"
                        >
                          📝 Chấm điểm
                        </button>
                      )}
                      {['admitted', 'active', 'paused', 'submitted'].includes(s.status) && (
                        <button
                          onClick={() => handleDeduct(s.id, displayName)}
                          className="bg-amber-500 text-white px-2.5 py-1.5 rounded-lg text-xs hover:bg-amber-600 font-medium transition-colors"
                        >
                          − Trừ điểm
                        </button>
                      )}
                      {s.sitting_status !== 'ended' && ['admitted', 'active', 'paused'].includes(s.status) && (
                        <button
                          onClick={() => handleExpel(s.id, displayName)}
                          className="bg-red-600 text-white px-2.5 py-1.5 rounded-lg text-xs hover:bg-red-700 font-medium transition-colors"
                        >
                          🚫 Khoá bài / Cấm thi
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {sessions.length === 0 && (
              <tr><td colSpan={13} className="text-center py-8 text-gray-400">Chưa có phiên thi nào</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {viewingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Bài làm của {viewingSession.displayName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Điểm hiện tại: <strong className="text-slate-800">{viewingSession.score ?? '-'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSession(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Đóng
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {(!viewingSession.items || viewingSession.items.length === 0) ? (
                <div className="text-center py-8 text-sm text-slate-500">Thí sinh chưa lưu câu trả lời nào.</div>
              ) : (
                viewingSession.items.map((item: any, idx: number) => (
                  <div key={item.question_id} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <div className="text-xs font-semibold text-indigo-700">
                      Câu {idx + 1} {item.question_type === 'essay' ? '(Tự luận)' : '(Trắc nghiệm)'}
                    </div>
                    {item.question_text && (
                      <div className="text-xs text-slate-500">{item.question_text}</div>
                    )}
                    {item.question_image_url && (
                      <div className="pt-1">
                        {/\.(mp4|webm|mov)(\?.*)?$/i.test(item.question_image_url) ? (
                          <video src={item.question_image_url} controls className="max-h-52 rounded-lg border bg-black" />
                        ) : (
                          <img src={item.question_image_url} alt={`Hình câu ${idx + 1}`} className="max-h-52 rounded-lg border object-contain" />
                        )}
                      </div>
                    )}
                    <div className="text-sm text-slate-900 font-medium whitespace-pre-wrap break-words pt-1">
                      {Array.isArray(item.answer) ? item.answer.join(', ') : String(item.answer || '')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
