import { useEffect, useRef, useState } from 'react'
import { uiAlert, uiConfirm } from '../components/UiDialog'
import { listCandidates, createCandidate, deleteCandidate, importCandidatesExcel } from '../api/candidates'

export default function CandidatesPage() {
  const [candidates, setCandidates] = useState<any[]>([])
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

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Quản lý Thí sinh</h1>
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
            className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-50 text-sm font-medium"
          >
            {importing ? 'Đang import...' : '📥 Import Excel (.xlsx)'}
          </button>
        </div>
      </div>

      {/* Hướng dẫn định dạng file Excel */}
      <div className="mb-4 p-3 rounded bg-blue-50 border border-blue-200 text-blue-800 text-xs">
        <strong>Định dạng file Excel (.xlsx):</strong> Hàng đầu tiên là tiêu đề với các cột: <br />
        <code className="bg-blue-100 px-1 rounded">CCCD/Hộ chiếu</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Họ tên</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Ngày sinh (YYYY-MM-DD)</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Đơn vị</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Năm tốt nghiệp</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Ngành</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Đối tượng</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Lần dự thi</code> &nbsp;
        <code className="bg-blue-100 px-1 rounded">Phòng</code>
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

      <form onSubmit={handleCreate} className="mb-6 grid grid-cols-3 gap-3">
        {[
          { key: 'cccd', label: 'CCCD *', required: true },
          { key: 'full_name', label: 'Họ tên *', required: true },
          { key: 'student_id', label: 'MSSV' },
          { key: 'class_name', label: 'Lớp / Ngành' },
          { key: 'faculty', label: 'Đơn vị / Khoa' },
        ].map(({ key, label, required }) => (
          <input
            key={key}
            value={(form as any)[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            placeholder={label}
            required={required}
            className="border rounded px-3 py-2"
          />
        ))}
        <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
          + Thêm
        </button>
      </form>

      {loading ? <p>Đang tải...</p> : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['CCCD', 'Họ tên', 'Ngày sinh', 'Đơn vị', 'Năm TN', 'Ngành', 'Đối tượng', 'Lần thi', 'Phòng', ''].map((h) => (
                  <th key={h} className="text-left px-4 py-3 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{c.cccd}</td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">{c.full_name}</td>
                  <td className="px-4 py-3">{c.birth_date || '-'}</td>
                  <td className="px-4 py-3">{c.faculty || '-'}</td>
                  <td className="px-4 py-3">{c.graduation_year ?? '-'}</td>
                  <td className="px-4 py-3">{c.class_name || '-'}</td>
                  <td className="px-4 py-3">{c.target_group || '-'}</td>
                  <td className="px-4 py-3 text-center">{c.attempt_number ?? 1}</td>
                  <td className="px-4 py-3">
                    {c.room_name ? (
                      <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded text-xs font-medium">
                        {c.room_name}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleDelete(c.id)} className="text-red-500 hover:text-red-700 text-xs">Xoá</button>
                  </td>
                </tr>
              ))}
              {candidates.length === 0 && (
                <tr><td colSpan={10} className="text-center py-8 text-gray-400">Chưa có thí sinh nào</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
