import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { listExams, listSittings, getQuestions, saveQuestions, uploadQuestionImage, importQuestionPackage } from '../api/exams'

interface Option { id: string; text: string }
interface Question {
  id: string
  type?: 'mcq' | 'essay'
  text: string
  image_url?: string | null
  options: Option[]
  correct_answers: string[]
  rubric?: string
  points: number
}

const OPT_IDS = ['A', 'B', 'C', 'D']

const emptyQuestion = (index: number, type: 'mcq' | 'essay' = 'mcq'): Question => ({
  id: `q${Date.now()}_${index}`,
  type,
  text: '',
  image_url: null,
  options: type === 'mcq' ? OPT_IDS.map((id) => ({ id, text: '' })) : [],
  correct_answers: [],
  rubric: '',
  points: 1,
})

// ── Parse plain-text format ────────────────────────────────────────────
function parseTextFormat(raw: string): Question[] {
  const questions: Question[] = []
  const blocks = raw.split(/\n(?=Câu\s*\d+[:.])/i).filter(Boolean)
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    if (!lines.length) continue
    const qText = lines[0].replace(/^Câu\s*\d+[:.\s]*/i, '').trim()
    const options: Option[] = []
    let correctAnswers: string[] = []
    for (const line of lines.slice(1)) {
      const optMatch = line.match(/^([A-Da-d])[.)]\s*(.+)/)
      if (optMatch) { options.push({ id: optMatch[1].toUpperCase(), text: optMatch[2].trim() }); continue }
      const ansMatch = line.match(/^(?:Đáp án|ĐÁP ÁN|Answer)[:\s]+([A-Da-d,\s]+)/i)
      if (ansMatch) {
        correctAnswers = ansMatch[1].split(/[,\s]+/).map((a) => a.trim().toUpperCase()).filter(Boolean)
      }
    }
    questions.push({
      id: `q${Date.now()}_${questions.length}`,
      text: qText,
      options: options.length > 0 ? options : OPT_IDS.map((id) => ({ id, text: '' })),
      correct_answers: correctAnswers,
      points: 1,
    })
  }
  return questions
}

// ── Parse Excel ────────────────────────────────────────────────────────
// Supported layouts (auto-detected):
//
// Layout 1 — Columns: STT | Câu hỏi | A | B | C | D | Đáp án | Điểm
// Layout 2 — Columns: Câu hỏi | A | B | C | D | Đáp án | Điểm   (no STT)
// Layout 3 — Columns: Câu | Nội dung | Lựa chọn A | Lựa chọn B | Lựa chọn C | Lựa chọn D | Đáp án đúng | Điểm
//
// Rules:
// - Header row is auto-detected (first row containing "câu" or "hỏi")
// - "Đáp án" column: single letter "B" or comma-list "A,C"
// - If no header found, treat row 1 as: STT|Nội dung|A|B|C|D|Đáp án|Điểm

function normalizeHeader(h: string): string {
  return h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '')
}

function findColIdx(headers: string[], ...keywords: string[]): number {
  const norms = headers.map(normalizeHeader)
  for (const kw of keywords) {
    const idx = norms.findIndex((h) => h.includes(kw))
    if (idx >= 0) return idx
  }
  return -1
}

function parseExcelBuffer(buffer: ArrayBuffer): { questions: Question[]; errors: string[] } {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const rows: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as string[][]

  if (rows.length < 2) return { questions: [], errors: ['File Excel trống hoặc không đủ dữ liệu'] }

  const errors: string[] = []

  // Detect header row
  let headerRowIdx = 0
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const joined = rows[i].join('').toLowerCase()
    if (joined.includes('câu') || joined.includes('hoi') || joined.includes('noi dung')) {
      headerRowIdx = i
      break
    }
  }

  const headers = rows[headerRowIdx].map(String)

  // Map column indices (exact single-letter match first for A/B/C/D)
  const normHeaders = headers.map((h) => h.trim().toLowerCase())
  const colQ    = findColIdx(headers, 'noidung', 'cauhoi', 'cauhỏi', 'noiduong', 'question', 'noidun')
  const colA    = normHeaders.indexOf('a') >= 0 ? normHeaders.indexOf('a') : findColIdx(headers, 'luachona', 'luachon a', 'dapa', 'dapana', 'optiona')
  const colB    = normHeaders.indexOf('b') >= 0 ? normHeaders.indexOf('b') : findColIdx(headers, 'luachonb', 'luachon b', 'dapb', 'dapanb', 'optionb')
  const colC    = normHeaders.indexOf('c') >= 0 ? normHeaders.indexOf('c') : findColIdx(headers, 'luachonc', 'luachon c', 'dapc', 'dapanc', 'optionc')
  const colD    = normHeaders.indexOf('d') >= 0 ? normHeaders.indexOf('d') : findColIdx(headers, 'luachond', 'luachon d', 'dapd', 'dapand', 'optiond')
  const colAns  = findColIdx(headers, 'dapandung', 'dapan', 'answer', 'ketqua', 'cautraloi')
  const colPts  = findColIdx(headers, 'diem', 'point', 'score', 'marks')

  // Fallback: positional mapping if headers not found
  // Expected order: [STT?], QuestionText, A, B, C, D, Answer, Points
  const useFallback = colQ < 0 || colAns < 0

  const questions: Question[] = []
  const dataRows = rows.slice(headerRowIdx + 1)

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i]
    if (row.every((c) => String(c).trim() === '')) continue // skip empty rows

    let qText: string, optA: string, optB: string, optC: string, optD: string, ansRaw: string, pts: number

    if (useFallback) {
      // Guess positions: if first cell looks like a number (STT), skip it
      const offset = /^\d+$/.test(String(row[0]).trim()) ? 1 : 0
      qText  = String(row[offset] ?? '').trim()
      optA   = String(row[offset + 1] ?? '').trim()
      optB   = String(row[offset + 2] ?? '').trim()
      optC   = String(row[offset + 3] ?? '').trim()
      optD   = String(row[offset + 4] ?? '').trim()
      ansRaw = String(row[offset + 5] ?? '').trim()
      pts    = parseFloat(String(row[offset + 6] ?? '1')) || 1
    } else {
      qText  = String(row[colQ] ?? '').trim()
      optA   = colA >= 0 ? String(row[colA] ?? '').trim() : ''
      optB   = colB >= 0 ? String(row[colB] ?? '').trim() : ''
      optC   = colC >= 0 ? String(row[colC] ?? '').trim() : ''
      optD   = colD >= 0 ? String(row[colD] ?? '').trim() : ''
      ansRaw = String(row[colAns] ?? '').trim()
      pts    = colPts >= 0 ? (parseFloat(String(row[colPts])) || 1) : 1
    }

    if (!qText) { errors.push(`Dòng ${i + headerRowIdx + 2}: bỏ qua vì thiếu nội dung câu hỏi`); continue }

    // Parse answer: "B" or "A,C" or "A B" or "AB"
    const correctAnswers = ansRaw
      .toUpperCase()
      .split(/[,\s]+/)
      .flatMap((s) => s.split('').filter((c) => /^[A-D]$/.test(c)))
      .filter((v, idx, arr) => arr.indexOf(v) === idx) // unique

    if (correctAnswers.length === 0) {
      errors.push(`Dòng ${i + headerRowIdx + 2}: "${qText.slice(0, 30)}..." — chưa có đáp án đúng`)
    }

    questions.push({
      id: `q${Date.now()}_${i}`,
      text: qText,
      options: [
        { id: 'A', text: optA },
        { id: 'B', text: optB },
        { id: 'C', text: optC },
        { id: 'D', text: optD },
      ],
      correct_answers: correctAnswers,
      points: pts,
    })
  }

  return { questions, errors }
}

// ── Main Component ─────────────────────────────────────────────────────
export default function QuestionsPage() {
  const [searchParams] = useSearchParams()
  const [exams, setExams]       = useState<any[]>([])
  const [sittings, setSittings] = useState<any[]>([])
  const [showEnded, setShowEnded] = useState(false)
  const [examId, setExamId]     = useState(searchParams.get('exam_id') || '')
  const [sittingId, setSittingId] = useState(searchParams.get('sitting_id') || '')
  const [questions, setQuestions] = useState<Question[]>([])
  const [msg, setMsg]           = useState('')
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null)
  const [saving, setSaving]     = useState(false)
  const [importText, setImportText] = useState('')
  const [showTextImport, setShowTextImport] = useState(false)
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor')
  const [xlsxErrors, setXlsxErrors] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pkgInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listExams().then((r) => {
      const all = r.data || []
      const filtered = showEnded ? all : all.filter((e: any) => !['ended', 'closed', 'completed'].includes(e.status))
      setExams(filtered)
      if (filtered.length > 0 && !filtered.some((e: any) => e.id === examId)) {
        setExamId(filtered[0].id)
      }
    })
  }, [showEnded])

  useEffect(() => {
    if (!examId) return
    listSittings(examId).then((r) => {
      const all = r.data || []
      const filtered = showEnded ? all : all.filter((s: any) => !['ended', 'closed', 'completed'].includes(s.status))
      setSittings(filtered)
      if (filtered.length > 0) setSittingId(filtered[0].id)
      else setSittingId('')
    })
  }, [examId, showEnded])

  useEffect(() => {
    if (!examId || !sittingId) return
    getQuestions(examId, sittingId).then((r) => {
      if (r.data.length > 0) setQuestions(r.data)
      else setQuestions([emptyQuestion(0)])
    }).catch(() => setQuestions([emptyQuestion(0)]))
  }, [examId, sittingId])

  // ── Excel import ──
  const handleExcelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setXlsxErrors([])
    const reader = new FileReader()
    reader.onload = (ev) => {
      const buffer = ev.target?.result as ArrayBuffer
      const { questions: parsed, errors } = parseExcelBuffer(buffer)
      setXlsxErrors(errors)
      if (parsed.length > 0) {
        setQuestions(parsed)
        setMsg(`✅ Đã nhập ${parsed.length} câu hỏi từ Excel.${errors.length ? ` (${errors.length} cảnh báo)` : ''}`)
      } else {
        setMsg('❌ Không đọc được câu hỏi nào. Kiểm tra lại định dạng file.')
      }
    }
    reader.readAsArrayBuffer(file)
    // reset so same file can be re-imported
    e.target.value = ''
  }

  // ── Package import (QTI XML/ZIP, Aiken, GIFT) ──
  const handlePackageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setMsg('')
    try {
      const res = await importQuestionPackage(file)
      setQuestions(res.data.questions)
      setMsg(`✅ Đã nhập ${res.data.count} câu hỏi từ file "${file.name}". Kiểm tra lại rồi nhấn Lưu.`)
    } catch (err: any) {
      setMsg('❌ Import thất bại: ' + (err.response?.data?.detail || err.message))
    } finally {
      e.target.value = ''
    }
  }

  // ── Text import ──
  const handleTextImport = () => {
    const parsed = parseTextFormat(importText)
    if (parsed.length === 0) { setMsg('❌ Không nhận ra định dạng văn bản. Xem hướng dẫn bên dưới.'); return }
    setQuestions(parsed)
    setImportText('')
    setShowTextImport(false)
    setMsg(`✅ Đã nhập ${parsed.length} câu hỏi từ văn bản. Kiểm tra lại rồi nhấn Lưu.`)
  }

  // ── Save ──
  const handleSave = async () => {
    if (!examId || !sittingId) return
    setSaving(true); setMsg('')
    try {
      const res = await saveQuestions(examId, sittingId, questions)
      setMsg(`✅ Đã lưu ${res.data.saved} câu hỏi thành công!`)
    } catch (err: any) {
      setMsg('❌ Lỗi: ' + (err.response?.data?.detail || err.message))
    } finally { setSaving(false) }
  }

  const addQuestion    = () => setQuestions((qs) => [...qs, emptyQuestion(qs.length)])
  const removeQuestion = (idx: number) => setQuestions((qs) => qs.filter((_, i) => i !== idx))
  const updateQuestion = (idx: number, field: keyof Question, value: any) =>
    setQuestions((qs) => qs.map((q, i) => i === idx ? { ...q, [field]: value } : q))
  const updateOption   = (qIdx: number, oIdx: number, text: string) =>
    setQuestions((qs) => qs.map((q, i) => i === qIdx
      ? { ...q, options: q.options.map((o, j) => j === oIdx ? { ...o, text } : o) } : q))
  const toggleCorrect  = (qIdx: number, optId: string) =>
    setQuestions((qs) => qs.map((q, i) => {
      if (i !== qIdx) return q
      const has = q.correct_answers.includes(optId)
      return { ...q, correct_answers: has ? q.correct_answers.filter((a) => a !== optId) : [...q.correct_answers, optId] }
    }))

  const changeQuestionType = (qIdx: number, newType: 'mcq' | 'essay') =>
    setQuestions((qs) => qs.map((q, i) => {
      if (i !== qIdx) return q
      return {
        ...q,
        type: newType,
        options: newType === 'mcq' && q.options.length === 0 ? OPT_IDS.map((id) => ({ id, text: '' })) : q.options,
      }
    }))

  const handleImageUpload = async (qIdx: number, file: File) => {
    setUploadingIdx(qIdx)
    try {
      const res = await uploadQuestionImage(file)
      updateQuestion(qIdx, 'image_url', res.data.url)
    } catch (err: any) {
      setMsg('❌ Upload ảnh thất bại: ' + (err.response?.data?.detail || err.message))
    } finally {
      setUploadingIdx(null)
    }
  }

  const totalPoints = questions.reduce((s, q) => s + (q.points || 1), 0)

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Nạp đề thi</h1>
          <p className="text-sm text-slate-500 mt-0.5">Nhập câu hỏi từ Excel, QTI/Aiken/GIFT hoặc văn bản và lưu vào ca thi</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {/* Excel import */}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.ods" className="hidden" onChange={handleExcelFile} />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm hover:bg-emerald-700 font-medium shadow-xs transition-colors"
          >
            Import Excel
          </button>
          {/* International format import (QTI / Aiken / GIFT) */}
          <input ref={pkgInputRef} type="file" accept=".xml,.zip,.txt,.gift,.aiken" className="hidden" onChange={handlePackageFile} />
          <button
            onClick={() => pkgInputRef.current?.click()}
            className="bg-teal-600 text-white px-4 py-2 rounded-xl text-sm hover:bg-teal-700 font-medium shadow-xs transition-colors"
          >
            Import QTI / Aiken / GIFT
          </button>
          {/* Text import */}
          <button
            onClick={() => setShowTextImport(!showTextImport)}
            className="bg-violet-600 text-white px-4 py-2 rounded-xl text-sm hover:bg-violet-700 font-medium shadow-xs transition-colors"
          >
            Import văn bản
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !sittingId}
            className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm hover:bg-indigo-700 disabled:opacity-50 font-medium shadow-sm shadow-indigo-600/20 transition-colors"
          >
            {saving ? 'Đang lưu...' : 'Lưu đề thi'}
          </button>
        </div>
      </div>

      {/* Selector */}
      <div className="bg-white p-4 rounded-lg shadow mb-4 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Kỳ thi:</label>
          <select value={examId}
            onChange={(e) => { setExamId(e.target.value); setSittingId(''); setQuestions([emptyQuestion(0)]) }}
            className="border rounded px-3 py-2 text-sm bg-white min-w-[200px]">
            <option value="">-- Chọn kỳ thi --</option>
            {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Ca thi:</label>
          <select value={sittingId}
            onChange={(e) => { setSittingId(e.target.value) }}
            className="border rounded px-3 py-2 text-sm bg-white min-w-[200px]">
            <option value="">-- Chọn ca thi --</option>
            {sittings.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
          </select>
        </div>
        <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showEnded}
            onChange={(e) => setShowEnded(e.target.checked)}
            className="rounded border-gray-300"
          />
          Hiện kỳ/ca đã thi
        </label>
        {questions.length > 0 && (
          <div className="ml-auto text-sm text-gray-600">
            <span className="font-semibold text-blue-700">{questions.length}</span> câu ·{' '}
            <span className="font-semibold text-blue-700">{totalPoints}</span> điểm
          </div>
        )}
      </div>

      {/* Excel format guide */}
      <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 mb-4 text-xs text-green-800">
        <span className="font-semibold">📊 Định dạng Excel:</span>{' '}
        File cần có các cột:{' '}
        <code className="bg-green-100 px-1 rounded">Câu hỏi</code>{' '}
        <code className="bg-green-100 px-1 rounded">A</code>{' '}
        <code className="bg-green-100 px-1 rounded">B</code>{' '}
        <code className="bg-green-100 px-1 rounded">C</code>{' '}
        <code className="bg-green-100 px-1 rounded">D</code>{' '}
        <code className="bg-green-100 px-1 rounded">Đáp án</code>{' '}
        <code className="bg-green-100 px-1 rounded">Điểm</code>{' '}
        (cột STT không bắt buộc). Đáp án ghi: <code className="bg-green-100 px-1 rounded">B</code> hoặc{' '}
        <code className="bg-green-100 px-1 rounded">A,C</code> cho nhiều đáp án đúng.
      </div>

      {/* Excel errors */}
      {xlsxErrors.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 mb-4">
          <div className="text-sm font-semibold text-orange-700 mb-1">⚠️ Cảnh báo khi import Excel:</div>
          <ul className="list-disc list-inside text-xs text-orange-700 space-y-0.5">
            {xlsxErrors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}

      {/* Floating toast so save/error feedback is visible at any scroll position */}
      {msg && (
        <div className={`fixed top-5 right-5 z-50 shadow-lg px-5 py-3.5 rounded-lg text-sm font-semibold flex items-center gap-3 ${msg.startsWith('✅') ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-white/80 hover:text-white text-xs ml-2">✕</button>
        </div>
      )}

      {/* Text import panel */}
      {showTextImport && (
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-5 mb-6">
          <h3 className="font-semibold text-purple-800 mb-2">📋 Import câu hỏi từ văn bản</h3>
          <pre className="text-xs bg-white border rounded p-3 text-gray-700 mb-3 whitespace-pre-wrap">{`Câu 1: Thủ đô của Việt Nam là thành phố nào?
A. Hồ Chí Minh
B. Hà Nội
C. Đà Nẵng
D. Huế
Đáp án: B

Câu 2: 2 + 2 = ?
A. 3
B. 4
C. 5
D. 6
Đáp án: B`}</pre>
          <textarea value={importText} onChange={(e) => setImportText(e.target.value)}
            rows={10} className="w-full border rounded px-3 py-2 text-sm font-mono"
            placeholder="Dán nội dung đề thi vào đây..." />
          <div className="flex gap-2 mt-3">
            <button onClick={handleTextImport} className="bg-purple-600 text-white px-4 py-2 rounded text-sm hover:bg-purple-700">
              ✅ Nhập vào editor
            </button>
            <button onClick={() => { setShowTextImport(false); setImportText('') }} className="text-sm text-gray-500 hover:underline px-3">
              Huỷ
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-4">
        {(['editor', 'preview'] as const).map((t) => (
          <button key={t} onClick={() => setActiveTab(t)}
            className={`px-4 py-2 rounded-t text-sm font-medium border-b-2 ${activeTab === t ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t === 'editor' ? '✏️ Chỉnh sửa' : '👁 Xem trước (thí sinh)'}
          </button>
        ))}
      </div>

      {activeTab === 'editor' ? (
        <div className="space-y-4">
          {!sittingId && (
            <div className="bg-yellow-50 border border-yellow-200 rounded p-4 text-sm text-yellow-800">
              ⚠️ Chọn Kỳ thi và Ca thi để bắt đầu soạn đề.
            </div>
          )}

          {questions.map((q, qIdx) => (
            <div key={q.id} className="bg-white rounded-lg shadow p-5 border-l-4 border-blue-400">
              <div className="flex items-start justify-between mb-3 gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">Câu {qIdx + 1}</span>
                  <select
                    value={q.type || 'mcq'}
                    onChange={(e) => changeQuestionType(qIdx, e.target.value as 'mcq' | 'essay')}
                    className="border rounded px-2 py-1 text-xs bg-gray-50 font-medium"
                  >
                    <option value="mcq">Trắc nghiệm</option>
                    <option value="essay">Tự luận (Lý thuyết)</option>
                  </select>
                  <label className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                    uploadingIdx === qIdx
                      ? 'bg-amber-50 text-amber-700 border-amber-200 cursor-wait'
                      : 'cursor-pointer bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200'
                  }`}>
                    {uploadingIdx === qIdx
                      ? '⏳ Đang tải lên...'
                      : q.image_url
                        ? '📷 Đổi ảnh / video'
                        : '📷 Thêm ảnh / video'}
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm,video/quicktime"
                      disabled={uploadingIdx === qIdx}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) handleImageUpload(qIdx, f)
                        e.target.value = ''
                      }}
                    />
                  </label>
                  {q.image_url && (
                    <button
                      onClick={() => updateQuestion(qIdx, 'image_url', null)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      {/\.(mp4|webm|mov)(\?.*)?$/i.test(q.image_url)
                        ? 'Xoá video'
                        : /\.gif(\?.*)?$/i.test(q.image_url)
                          ? 'Xoá ảnh GIF'
                          : 'Xoá ảnh'}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-500">Điểm:</label>
                  <input type="number" min={0.5} step={0.5} value={q.points}
                    onChange={(e) => updateQuestion(qIdx, 'points', parseFloat(e.target.value) || 1)}
                    className="border rounded px-2 py-1 text-sm w-16" />
                  <button onClick={() => removeQuestion(qIdx)}
                    className="text-red-400 hover:text-red-600 text-xs px-2 py-1 rounded hover:bg-red-50">
                    🗑 Xoá
                  </button>
                </div>
              </div>

              <textarea value={q.text} onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
                rows={2} className="w-full border rounded px-3 py-2 text-sm mb-3 resize-none"
                placeholder={`Nhập nội dung câu hỏi ${qIdx + 1}...`} />

              {q.image_url && (
                <div className="mb-3">
                  {/\.(mp4|webm|mov)(\?.*)?$/i.test(q.image_url) ? (
                    <video src={q.image_url} controls className="max-h-56 rounded border bg-black" />
                  ) : (
                    <img src={q.image_url} alt={`Ảnh câu ${qIdx + 1}`} className="max-h-48 rounded border object-contain" />
                  )}
                </div>
              )}

              {(q.type || 'mcq') === 'essay' ? (
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Đáp án gợi ý / Barem chấm điểm (tuỳ chọn — thí sinh không thấy):
                  </label>
                  <textarea
                    value={q.rubric || ''}
                    onChange={(e) => updateQuestion(qIdx, 'rubric', e.target.value)}
                    rows={2}
                    className="w-full border rounded px-3 py-2 text-sm bg-amber-50/40"
                    placeholder="Nhập ý chính cần có để giám khảo tham khảo..."
                  />
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {q.options.map((opt, oIdx) => {
                      const isCorrect = q.correct_answers.includes(opt.id)
                      return (
                        <div key={opt.id} className={`flex items-center gap-2 rounded px-3 py-2 border ${isCorrect ? 'bg-green-50 border-green-400' : 'bg-gray-50 border-gray-200'}`}>
                          <span className="font-bold text-sm w-6 text-gray-600">{opt.id}.</span>
                          <input type="text" value={opt.text} onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                            className="flex-1 bg-transparent border-none outline-none text-sm"
                            placeholder={`Đáp án ${opt.id}...`} />
                          <button onClick={() => toggleCorrect(qIdx, opt.id)}
                            className={`text-xs px-2 py-0.5 rounded font-medium ${isCorrect ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-600 hover:bg-green-100'}`}>
                            {isCorrect ? '✓ Đúng' : 'Đúng?'}
                          </button>
                        </div>
                      )
                    })}
                  </div>

                  {q.correct_answers.length === 0 && (
                    <p className="text-xs text-orange-500 mt-2">⚠️ Chưa chọn đáp án đúng</p>
                  )}
                </>
              )}
            </div>
          ))}

          <button onClick={addQuestion}
            className="w-full border-2 border-dashed border-blue-300 text-blue-600 py-3 rounded-lg text-sm hover:bg-blue-50 font-medium">
            + Thêm câu hỏi
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-blue-900 text-white px-6 py-3 rounded-lg flex justify-between items-center">
            <span className="font-bold">{sittings.find((s) => s.id === sittingId)?.name || 'Ca thi'}</span>
            <span className="font-mono bg-blue-800 px-3 py-1 rounded">⏱ 60:00</span>
          </div>
          {questions.map((q, idx) => (
            <div key={q.id} className="bg-white p-6 rounded-lg shadow">
              <div className="font-semibold mb-3">
                Câu {idx + 1}: {q.text || <span className="text-gray-400 italic">(chưa nhập nội dung)</span>}
              </div>
              {q.image_url && (
                <div className="mb-3">
                  {/\.(mp4|webm|mov)(\?.*)?$/i.test(q.image_url) ? (
                    <video src={q.image_url} controls className="max-h-64 rounded border bg-black" />
                  ) : (
                    <img src={q.image_url} alt={`Ảnh câu ${idx + 1}`} className="max-h-60 rounded border object-contain" />
                  )}
                </div>
              )}
              {(q.type || 'mcq') === 'essay' ? (
                <textarea disabled rows={4} className="w-full border rounded p-3 text-sm bg-gray-50" placeholder="Thí sinh nhập câu trả lời tự luận tại đây..." />
              ) : (
                <div className="space-y-2">
                  {q.options.map((opt) => (
                    <label key={opt.id} className="flex items-center gap-3 p-3 rounded border hover:bg-gray-50 cursor-pointer">
                      <input type="radio" name={`prev_${q.id}`} disabled />
                      <span>{opt.text || <span className="text-gray-400 italic">(chưa nhập)</span>}</span>
                      {q.correct_answers.includes(opt.id) && (
                        <span className="ml-auto text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded font-medium">✓ Đáp án</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
              <div className="mt-2 text-xs text-gray-400">{q.points} điểm</div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom sticky save */}
      {activeTab === 'editor' && questions.length > 0 && sittingId && (
        <div className="mt-6 flex justify-between items-center bg-white p-4 rounded-lg shadow sticky bottom-4 border">
          <span className="text-sm text-gray-600">
            {questions.length} câu · Tổng{' '}
            <span className="font-semibold text-blue-700">{totalPoints}</span> điểm
          </span>
          <button onClick={handleSave} disabled={saving}
            className="bg-blue-600 text-white px-6 py-2 rounded font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Đang lưu...' : '💾 Lưu đề thi'}
          </button>
        </div>
      )}
    </div>
  )
}
