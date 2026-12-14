import { useEffect, useState } from 'react'
import client from '../api/client'
import { uiAlert, uiConfirm } from '../components/UiDialog'
import { useNavigate } from 'react-router-dom'
import {
  listExams, createExam, updateExam, deleteExam,
  listSittings, createSitting, deleteSitting,
} from '../api/exams'

const EXAM_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  draft: { text: 'Nháp', cls: 'bg-yellow-100 text-yellow-800' },
  active: { text: 'Đang diễn ra', cls: 'bg-green-100 text-green-800' },
  closed: { text: 'Đã kết thúc', cls: 'bg-gray-200 text-gray-700' },
}

const SITTING_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Chờ bắt đầu', cls: 'bg-yellow-100 text-yellow-800' },
  running: { text: 'Đang thi', cls: 'bg-green-100 text-green-800' },
  ended: { text: 'Đã kết thúc', cls: 'bg-gray-200 text-gray-700' },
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
    await createSitting(examId, { name: sitName.trim(), duration_minutes: Number(sitDuration) || 60 })
    setSitName('')
    setSitDuration(60)
    loadSittings(examId)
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
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Quản lý Kỳ thi</h1>
        <div className="flex gap-2 bg-gray-100 p-1 rounded-lg">
          <button
            onClick={() => setTab('current')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
              tab === 'current' ? 'bg-white shadow text-blue-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Kỳ thi hiện tại ({exams.filter((e) => e.status !== 'closed').length})
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
              tab === 'history' ? 'bg-white shadow text-blue-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            📜 Lịch sử kỳ thi ({exams.filter((e) => e.status === 'closed').length})
          </button>
        </div>
      </div>

      {tab === 'current' && (
        <form onSubmit={handleCreate} className="mb-6 flex gap-3">
          <input
            value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Tên kỳ thi (VD: Kỳ thi Sát hạch 2026)" required
            className="border rounded px-3 py-2 flex-1"
          />
          <input
            value={desc} onChange={(e) => setDesc(e.target.value)}
            placeholder="Mô tả (tuỳ chọn)"
            className="border rounded px-3 py-2 flex-1"
          />
          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 font-medium">
            + Tạo kỳ thi
          </button>
        </form>
      )}

      {loading ? <p>Đang tải...</p> : (
        <div className="space-y-4">
          {filteredExams.map((exam) => {
            const st = EXAM_STATUS_LABEL[exam.status] || { text: exam.status, cls: 'bg-gray-100' }
            const isExpanded = expandedExamId === exam.id
            const examSittings = sittings[exam.id] || []

            return (
              <div key={exam.id} className="bg-white rounded-lg shadow overflow-hidden border">
                <div className="flex items-center justify-between px-5 py-4 hover:bg-gray-50">
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => toggleExpand(exam.id)}
                      className="text-gray-500 hover:text-blue-600 font-mono text-sm px-2 py-1 rounded border"
                    >
                      {isExpanded ? '▼ Thu gọn' : '▶ Ca thi'}
                    </button>
                    <div>
                      <div className="font-semibold text-base">{exam.name}</div>
                      {exam.description && <div className="text-xs text-gray-500">{exam.description}</div>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-1 rounded text-xs font-medium ${st.cls}`}>{st.text}</span>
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
                      <form onSubmit={(e) => handleCreateSitting(e, exam.id)} className="flex gap-2 mb-4">
                        <input
                          value={sitName}
                          onChange={(e) => setSitName(e.target.value)}
                          placeholder="Tên ca thi (VD: Ca 1 - Sáng)"
                          required
                          className="border rounded px-3 py-1.5 text-sm flex-1 bg-white"
                        />
                        <input
                          type="number"
                          min={1}
                          value={sitDuration}
                          onChange={(e) => setSitDuration(Number(e.target.value))}
                          className="border rounded px-3 py-1.5 text-sm w-28 bg-white"
                          title="Thời lượng (phút)"
                        />
                        <span className="self-center text-xs text-gray-500">phút</span>
                        <button
                          type="submit"
                          className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm hover:bg-indigo-700"
                        >
                          + Thêm ca thi
                        </button>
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
                                  {s.started_at ? new Date(s.started_at).toLocaleString('vi-VN') : '-'}
                                </td>
                                <td className="px-3 py-2 text-gray-500">
                                  {s.ended_at ? new Date(s.ended_at).toLocaleString('vi-VN') : '-'}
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
