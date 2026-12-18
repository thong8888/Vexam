import { useEffect, useRef, useState } from 'react'
import { uiAlert, uiConfirm } from '../components/UiDialog'
import { listCandidates, createCandidate, deleteCandidate, importCandidatesExcel } from '../api/candidates'

export default function CandidatesPage() {
  const [candidates, setCandidates] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ cccd: '', full_name: '', student_id: '', class_name: '', faculty: '' })
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ imported: number; updated?: number; skipped: number; errors: string[] } | null>(null)
  const [importError, setImportError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const load = () => {
    listCandidates().then((r) => setCandidates(r.data)).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload: any = { ...form }
    if (!payload.student_id) delete payload.student_id
    if (!payload.class_name) delete payload.class_name
    if (!payload.faculty) delete payload.faculty
    try {
      await createCandidate(payload)
      setForm({ cccd: '', full_name: '', student_id: '', class_name: '', faculty: '' })
      load()
      await uiAlert('Đã thêm thí sinh thành công!')
    } catch (err: any) {
      const detail = err?.response?.data?.detail
      const msg = Array.isArray(detail)
        ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join('\n')
        : (detail || 'Dữ liệu không hợp lệ (CCCD phải từ 9–20 ký tự)')
      await uiAlert(msg)
    }
  }

  const handleDelete = async (id: string) => {
    if (!(await uiConfirm('Xoá thí sinh này?'))) return
    await deleteCandidate(id)
    load()
    await uiAlert('Đã xoá thí sinh thành công!')
  }

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setImportResult(null)
    setImportError('')
    try {
      const res = await importCandidatesExcel(file)
      setImportResult(res.data)
      load()
    } catch (err: any) {
      setImportError(err.response?.data?.detail || 'Import Excel thất bại')
    } finally {
      setImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const filteredCandidates = candidates.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (c.cccd || '').toLowerCase().includes(q) ||
      (c.full_name || '').toLowerCase().includes(q) ||
      (c.room_name || '').toLowerCase().includes(q) ||
      (c.class_name || '').toLowerCase().includes(q) ||
      (c.faculty || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý Thí sinh</h1>
          <p className="text-sm text-slate-500 mt-0.5">Thêm mới, nhập từ Excel và tra cứu danh sách thí sinh</p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleImportExcel}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-xl hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium shadow-sm shadow-emerald-600/20 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" x2="12" y1="15" y2="3" />
            </svg>
            {importing ? 'Đang import...' : 'Import Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Hướng dẫn định dạng file Excel */}
      <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 text-indigo-900 text-xs leading-relaxed">
        <strong className="font-semibold">Định dạng file Excel (.xlsx):</strong> Hàng đầu tiên là tiêu đề với các cột:{' '}
        <span className="inline-flex flex-wrap gap-1 mt-1">
          {['CCCD/Hộ chiếu', 'Họ tên', 'Ngày sinh (YYYY-MM-DD)', 'Đơn vị', 'Năm tốt nghiệp', 'Ngành', 'Đối tượng', 'Lần dự thi', 'Phòng'].map((col) => (
            <code key={col} className="bg-white/80 border border-indigo-200/60 px-1.5 py-0.5 rounded-md text-[11px]">{col}</code>
          ))}
        </span>
      </div>

      {importError && (
        <div className="mb-4 p-3 rounded bg-red-50 border border-red-200 text-red-700 text-sm">
          {importError}
        </div>
      )}
      {importResult && (
        <div className="mb-4 p-3 rounded bg-green-50 border border-green-200 text-green-800 text-sm">
          <div>
            Import hoàn tất: <strong>{importResult.imported}</strong> đã thêm,{' '}
            <strong>{importResult.updated ?? 0}</strong> đã cập nhật (trùng CCCD),{' '}
            <strong>{importResult.skipped}</strong> bỏ qua.
          </div>
          {importResult.errors.length > 0 && (
            <ul className="mt-1 list-disc list-inside text-red-700">
              {importResult.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={handleCreate} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        {[
          { key: 'cccd', label: 'CCCD / Hộ chiếu *', placeholder: 'Nhập 9–20 ký tự', required: true },
          { key: 'full_name', label: 'Họ và tên *', placeholder: 'Nguyễn Văn A', required: true },
          { key: 'student_id', label: 'MSSV', placeholder: 'Tuỳ chọn' },
          { key: 'class_name', label: 'Lớp / Ngành', placeholder: 'Tuỳ chọn' },
          { key: 'faculty', label: 'Đơn vị / Khoa', placeholder: 'Tuỳ chọn' },
        ].map(({ key, label, placeholder, required }) => (
          <div key={key}>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">{label}</label>
            <input
              value={(form as any)[key]}
              onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              placeholder={placeholder}
              required={required}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
          </div>
        ))}
        <button type="submit" className="bg-indigo-600 text-white px-4 py-2.5 rounded-xl hover:bg-indigo-700 text-sm font-medium shadow-sm shadow-indigo-600/20 transition-colors">
          + Thêm thí sinh
        </button>
      </form>

      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm font-semibold text-slate-800">
            Danh sách thí sinh <span className="text-slate-400 font-normal">({filteredCandidates.length})</span>
          </div>
          <div className="relative w-full sm:w-72">
            <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo CCCD, họ tên, phòng..."
              className="w-full pl-9 pr-3.5 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  {['CCCD', 'Họ tên', 'Ngày sinh', 'Đơn vị', 'Năm TN', 'Ngành', 'Đối tượng', 'Lần thi', 'Phòng', ''].map((h) => (
                    <th key={h} className="text-left px-4 py-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCandidates.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.cccd}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{c.full_name}</td>
                    <td className="px-4 py-3 text-slate-600">{c.birth_date || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.faculty || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.graduation_year ?? '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.class_name || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.target_group || '-'}</td>
                    <td className="px-4 py-3 text-center text-slate-700">{c.attempt_number ?? 1}</td>
                    <td className="px-4 py-3">
                      {c.room_name ? (
                        <span className="bg-indigo-50 text-indigo-700 border border-indigo-200/60 px-2.5 py-0.5 rounded-full text-xs font-medium">
                          {c.room_name}
                        </span>
                      ) : <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-medium transition-colors"
                      >
                        Xoá
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredCandidates.length === 0 && (
                  <tr><td colSpan={10} className="text-center py-10 text-slate-400">Không tìm thấy thí sinh nào</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
