import { useEffect, useState } from 'react'
import client from '../api/client'
import { uiAlert, uiConfirm } from '../components/UiDialog'
import DateTimePicker from '../components/DateTimePicker'
import { useNavigate } from 'react-router-dom'
import {
  listExams, createExam, updateExam, deleteExam,
  listSittings, createSitting, deleteSitting,
} from '../api/exams'

const EXAM_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  draft: { text: 'Chưa bắt đầu', cls: 'bg-amber-50 text-amber-700 border border-amber-200/80' },
  active: { text: 'Đang diễn ra', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80' },
  closed: { text: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-600 border border-slate-200/80' },
}

const SITTING_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Chờ bắt đầu', cls: 'bg-amber-50 text-amber-700 border border-amber-200/80' },
  running: { text: 'Đang thi', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80' },
  ended: { text: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-600 border border-slate-200/80' },
}

export default function ExamsPage() {
  const navigate = useNavigate()
  const [exams, setExams] = useState<any[]>([])
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'current' | 'history'>('current')

  // Expanded exam sittings
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null)
  const [sittings, setSittings] = useState<Record<string, any[]>>({})
  const [sitName, setSitName] = useState('')
  const [sitDuration, setSitDuration] = useState(60)
  const [sitScheduledStart, setSitScheduledStart] = useState('')

  const load = () => {
    listExams().then((r) => setExams(r.data)).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const loadSittings = async (examId: string) => {
    const res = await listSittings(examId)
    setSittings((prev) => ({ ...prev, [examId]: res.data }))
  }

  const toggleExpand = (examId: string) => {
    if (expandedExamId === examId) {
      setExpandedExamId(null)
    } else {
      setExpandedExamId(examId)
      loadSittings(examId)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    await createExam({ name, description: desc || undefined })
    setName(''); setDesc('')
    load()
  }

  const handleStatusChange = async (id: string, status: string) => {
    await updateExam(id, { status })
    load()
  }

  const handleDelete = async (id: string) => {
    if (!(await uiConfirm('Xoá kỳ thi này?'))) return
    await deleteExam(id)
    load()
  }

  const handleCreateSitting = async (e: React.FormEvent, examId: string) => {
    e.preventDefault()
    if (!sitName.trim()) return
    await createSitting(examId, {
      name: sitName.trim(),
      duration_minutes: Number(sitDuration) || 60,
      scheduled_start_at: sitScheduledStart ? new Date(sitScheduledStart).toISOString() : undefined,
    })
    setSitName('')
    setSitDuration(60)
    setSitScheduledStart('')
    loadSittings(examId)
    await uiAlert('Đã thêm ca thi thành công!')
  }

  const handleDeleteSitting = async (examId: string, sittingId: string) => {
    if (!(await uiConfirm('Xoá ca thi này?'))) return
    await deleteSitting(examId, sittingId)
    loadSittings(examId)
  }

  const filteredExams = exams.filter((ex) =>
    tab === 'history' ? ex.status === 'closed' : ex.status !== 'closed'
  )

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý Kỳ thi</h1>
          <p className="text-sm text-slate-500 mt-0.5">Tạo kỳ thi, quản lý ca thi và theo dõi lịch sử</p>
        </div>
        <div className="flex gap-1.5 bg-slate-200/70 p-1 rounded-xl self-start">
          <button
            onClick={() => setTab('current')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              tab === 'current' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kỳ thi hiện tại ({exams.filter((e) => e.status !== 'closed').length})
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              tab === 'history' ? 'bg-white shadow-xs text-indigo-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lịch sử kỳ thi ({exams.filter((e) => e.status === 'closed').length})
          </button>
        </div>
      </div>

      {tab === 'current' && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row gap-4 sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Tên kỳ thi *</label>
            <input
              value={name} onChange={(e) => setName(e.target.value)}
              placeholder="VD: Kỳ thi Sát hạch 2026" required
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Mô tả (tuỳ chọn)</label>
            <input
              value={desc} onChange={(e) => setDesc(e.target.value)}
              placeholder="Ghi chú ngắn cho kỳ thi"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <button type="submit" className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl hover:bg-indigo-700 text-sm font-medium shadow-sm shadow-indigo-600/20 transition-colors shrink-0">
            + Tạo kỳ thi
          </button>
        </form>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white border border-slate-200/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredExams.map((exam) => {
            const st = EXAM_STATUS_LABEL[exam.status] || { text: exam.status, cls: 'bg-slate-100 text-slate-700' }
            const isExpanded = expandedExamId === exam.id
            const examSittings = sittings[exam.id] || []

            return (
              <div key={exam.id} className="bg-white rounded-2xl shadow-xs overflow-hidden border border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      onClick={() => toggleExpand(exam.id)}
                      className="text-slate-600 hover:text-indigo-600 hover:border-indigo-200 text-xs font-medium px-3 py-1.5 rounded-xl border border-slate-200 bg-white transition-colors shrink-0"
                    >
                      {isExpanded ? '▼ Thu gọn' : '▶ Ca thi'}
                    </button>
                    <div className="min-w-0">
                      <div className="font-semibold text-base text-slate-900 truncate">{exam.name}</div>
                      {exam.description && <div className="text-xs text-slate-500 truncate">{exam.description}</div>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${st.cls}`}>{st.text}</span>
                    <span className="text-xs text-gray-400">
                      {new Date(exam.created_at).toLocaleDateString('vi-VN')}
                    </span>

                    {exam.status === 'draft' && (
                      <button
                        onClick={() => handleStatusChange(exam.id, 'active')}
                        className="text-xs bg-green-600 text-white px-2.5 py-1 rounded hover:bg-green-700"
                      >
                        Kích hoạt
                      </button>
                    )}
                    {exam.status === 'active' && (
                      <button
                        onClick={() => handleStatusChange(exam.id, 'closed')}
                        className="text-xs bg-gray-600 text-white px-2.5 py-1 rounded hover:bg-gray-700"
                      >
                        Kết thúc & Lưu lịch sử
                      </button>
                    )}
                    {exam.status === 'closed' && (
                      <>
                      <button
                        onClick={async () => {
                          try {
                            const res = await client.get(`/admin/exams/${exam.id}/export-results`, { responseType: 'blob' })
                            const blob = new Blob([res.data], {
                              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                            })
                            const url = URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = url
                            a.download = `ket_qua_${exam.name.replace(/\s+/g, '_')}.xlsx`
                            document.body.appendChild(a)
                            a.click()
                            a.remove()
                            URL.revokeObjectURL(url)
                          } catch (err: any) {
                            await uiAlert(err?.response?.data?.detail || 'Không thể xuất file Excel')
                          }
                        }}
                        className="text-xs bg-emerald-600 text-white px-2.5 py-1 rounded hover:bg-emerald-700"
                      >
                        📥 Xuất Excel
                      </button>
                      <button
                        onClick={() => handleStatusChange(exam.id, 'active')}
                        className="text-xs bg-blue-600 text-white px-2.5 py-1 rounded hover:bg-blue-700"
                      >
                        Mở lại
                      </button>
                      </>
                    )}
                    <button
                      onClick={() => handleDelete(exam.id)}
                      className="text-red-500 hover:text-red-700 text-xs ml-2"
                    >
                      Xoá
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="bg-gray-50 border-t px-6 py-4">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3">Danh sách Ca thi</h3>

                    {exam.status !== 'closed' && (
                      <form onSubmit={(e) => handleCreateSitting(e, exam.id)} className="bg-white border border-slate-200/80 rounded-2xl p-4 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end shadow-xs">
                        <div className="md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tên ca thi *</label>
                          <input
                            value={sitName}
                            onChange={(e) => setSitName(e.target.value)}
                            placeholder="VD: Ca 1 - Sáng"
                            required
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Thời lượng (phút)</label>
                          <input
                            type="number"
                            min={1}
                            value={sitDuration}
                            onChange={(e) => setSitDuration(Number(e.target.value))}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>
                        <div className="md:col-span-4">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-semibold text-slate-600">
                              Giờ mở tự động <span className="font-normal text-slate-400">(bỏ trống = thủ công)</span>
                            </label>
                            {sitScheduledStart && (
                              <button
                                type="button"
                                onClick={() => setSitScheduledStart('')}
                                className="text-[11px] text-rose-500 hover:underline"
                              >
                                Xoá giờ
                              </button>
                            )}
                          </div>
                          <DateTimePicker
                            value={sitScheduledStart}
                            onChange={setSitScheduledStart}
                            placeholder="Chọn ngày & giờ mở..."
                          />
                        </div>
                        <div className="md:col-span-2">
                          <button
                            type="submit"
                            className="w-full bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-indigo-700 shadow-sm shadow-indigo-600/20 transition-colors"
                          >
                            + Thêm ca thi
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="bg-white rounded border overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-gray-100 border-b">
                          <tr>
                            <th className="text-left px-3 py-2">Tên ca thi</th>
                            <th className="text-left px-3 py-2">Thời lượng</th>
                            <th className="text-left px-3 py-2">Trạng thái</th>
                            <th className="text-left px-3 py-2">Bắt đầu</th>
                            <th className="text-left px-3 py-2">Kết thúc</th>
                            <th className="px-3 py-2 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {examSittings.map((s) => {
                            const sst = SITTING_STATUS_LABEL[s.status] || { text: s.status, cls: 'bg-gray-100' }
                            return (
                              <tr key={s.id} className="border-b last:border-0 hover:bg-gray-50">
                                <td className="px-3 py-2 font-medium">{s.name}</td>
                                <td className="px-3 py-2">{s.duration_minutes} phút</td>
                                <td className="px-3 py-2">
                                  <span className={`px-2 py-0.5 rounded ${sst.cls}`}>{sst.text}</span>
                                </td>
                                <td className="px-3 py-2 text-gray-500">
                                  {s.started_at
                                    ? new Date(s.started_at).toLocaleString('vi-VN')
                                    : s.scheduled_start_at
                                      ? <span className="text-indigo-600 font-medium">Dự kiến: {new Date(s.scheduled_start_at).toLocaleString('vi-VN')}</span>
                                      : '-'}
                                </td>
                                <td className="px-3 py-2 text-gray-500">
                                  {s.ended_at
                                    ? new Date(s.ended_at).toLocaleString('vi-VN')
                                    : s.scheduled_start_at
                                      ? <span className="text-slate-500">Dự kiến: {new Date(new Date(s.scheduled_start_at).getTime() + (s.duration_minutes || 60) * 60000).toLocaleString('vi-VN')}</span>
                                      : '-'}
                                </td>
                                <td className="px-3 py-2 text-right space-x-2">
                                  <button
                                    onClick={() => navigate(`../monitor?sitting_id=${s.id}`)}
                                    className="text-blue-600 hover:underline font-medium"
                                  >
                                    Giám sát →
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSitting(exam.id, s.id)}
                                    className="text-red-500 hover:text-red-700"
                                  >
                                    Xoá
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                          {examSittings.length === 0 && (
                            <tr>
                              <td colSpan={6} className="text-center py-4 text-gray-400">
                                Chưa có ca thi nào. Hãy tạo ca thi ở trên.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {filteredExams.length === 0 && (
            <div className="bg-white rounded-lg shadow p-8 text-center text-gray-400">
              {tab === 'history' ? 'Chưa có kỳ thi nào trong lịch sử.' : 'Chưa có kỳ thi nào.'}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
