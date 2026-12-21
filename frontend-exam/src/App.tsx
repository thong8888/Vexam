import { useState, useEffect, useRef } from 'react'
import client from './api'
import { useExamAuth } from './stores/auth'
import WaitingMiniGame from './components/WaitingMiniGame'

interface Question {
  id: string
  type?: 'mcq' | 'essay'
  text: string
  image_url?: string | null
  allow_multiple?: boolean
  options: { id: string; text: string }[]
}

export default function App() {
  const { token, sessionId, setAuth, clearAuth } = useExamAuth()
  const [cccd, setCccd] = useState('')
  const [sittingId, setSittingId] = useState('')
  const [sittings, setSittings] = useState<{ id: string; name: string; exam_name: string; status: string }[]>([])
  const [error, setError] = useState('')
  const [sessionData, setSessionData] = useState<any>(null)
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [submittedScore, setSubmittedScore] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const [tabWarningOpen, setTabWarningOpen] = useState(false)
  const [submitModalOpen, setSubmitModalOpen] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d?.demo_mode) setDemoMode(true)
      })
      .catch(() => {})
  }, [])

  const handleLogout = () => {
    clearAuth()
    setSessionData(null)
    setAnswers({})
    setSubmittedScore(null)
    setSecondsLeft(null)
  }

  const loadSession = async () => {
    try {
      const r = await client.get('/exam/session')
      setSessionData(r.data)
      if (r.data.answers) {
        setAnswers(r.data.answers)
      }
      if (r.data.duration_minutes && r.data.started_at) {
        const endMs = new Date(r.data.started_at).getTime() + r.data.duration_minutes * 60000
        setSecondsLeft(Math.max(0, Math.floor((endMs - Date.now()) / 1000)))
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        clearAuth()
      }
    }
  }

  useEffect(() => {
    if (!token) {
      client.get('/exam/auth/sittings').then((r) => {
        setSittings(r.data)
        if (r.data.length > 0 && !sittingId) {
          setSittingId(r.data[0].id)
        }
      }).catch(() => {})
    }
  }, [token])

  useEffect(() => {
    if (token) {
      loadSession()
      const hb = setInterval(() => {
        client.post('/exam/heartbeat').catch(() => {})
        loadSession()
      }, 10000)
      return () => clearInterval(hb)
    }
  }, [token])

  useEffect(() => {
    if (!token || submittedScore !== null || sessionData?.status !== 'active' || sessionData?.sitting_status !== 'running' || sessionData?.submitted_at) return
    const onVisChange = () => {
      if (document.hidden) {
        client.post('/exam/tab-switch').catch(() => {})
        setTabWarningOpen(true)
      }
    }
    document.addEventListener('visibilitychange', onVisChange)
    return () => document.removeEventListener('visibilitychange', onVisChange)
  }, [token, submittedScore, sessionData?.status, sessionData?.sitting_status, sessionData?.submitted_at])

  useEffect(() => {
    if (secondsLeft === null || sessionData?.status !== 'active' || sessionData?.sitting_status !== 'running') return
    if (secondsLeft === 0 && submittedScore === null) {
      client.post('/exam/submit').then((r) => setSubmittedScore(r.data.score)).catch(() => {})
      return
    }
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => (s !== null && s > 0 ? s - 1 : 0))
    }, 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [secondsLeft, sessionData?.status, sessionData?.sitting_status, submittedScore])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const r = await client.post('/exam/auth/login', { cccd, sitting_id: sittingId })
      setAuth(r.data.access_token, r.data.session_id)
    } catch (err: any) {
      const detail = err.response?.data?.detail
      const msg = Array.isArray(detail)
        ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ')
        : typeof detail === 'string'
        ? detail
        : 'Đăng nhập thất bại'
      setError(msg)
    }
  }

  const handleSelect = async (qId: string, optId: string, allowMultiple = false) => {
    const prev = answers[qId] || []
    const next = allowMultiple
      ? (prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId])
      : [optId]
    setAnswers((a) => ({ ...a, [qId]: next }))
    await client.post('/exam/answers', { question_id: qId, answer: next }).catch(() => {})
  }

  const handleEssayChange = (qId: string, text: string) => {
    setAnswers((a) => ({ ...a, [qId]: [text] }))
  }

  const handleEssayBlur = async (qId: string, text: string) => {
    await client.post('/exam/answers', { question_id: qId, answer: [text] }).catch(() => {})
  }

  const handleSubmit = async () => {
    setSubmitModalOpen(true)
  }

  const confirmSubmit = async () => {
    setSubmitModalOpen(false)
    const r = await client.post('/exam/submit')
    setSubmittedScore(r.data.score)
  }

  if (!token) {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-slate-950 px-4 py-8">
        {/* Ambient background glow */}
        <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl" />

        <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
          {/* Left branding & exam guide */}
          <div className="hidden md:flex flex-col justify-between p-10 bg-gradient-to-br from-indigo-600/90 via-blue-700/90 to-slate-900 text-white">
            <div>
              <div className="inline-flex items-center gap-3 mb-8">
                <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center font-bold text-lg border border-white/20">
                  vE
                </div>
                <div>
                  <div className="text-xl font-bold tracking-tight">vExam</div>
                  <div className="text-xs text-blue-100/80">Hệ thống thi trực tuyến</div>
                </div>
              </div>
              <h2 className="text-2xl font-bold leading-snug mb-3">
                Sẵn sàng cho kỳ thi của bạn
              </h2>
              <p className="text-sm text-blue-100/80 leading-relaxed">
                Đăng nhập bằng số CCCD/Hộ chiếu và chọn đúng ca thi được phân công để vào phòng chờ.
              </p>
            </div>

            <div className="space-y-3 text-xs text-blue-100/90 bg-white/10 rounded-2xl p-4 border border-white/10">
              <div className="font-semibold text-white">Lưu ý khi làm bài:</div>
              <ul className="space-y-1.5 list-disc list-inside">
                <li>Không chuyển tab hoặc thoát khỏi màn hình thi.</li>
                <li>Bài làm được tự động lưu liên tục theo thời gian thực.</li>
                <li>Liên hệ giám thị phòng nếu cần hỗ trợ kỹ thuật.</li>
              </ul>
            </div>
          </div>

          {/* Right login form */}
          <div className="bg-white p-8 sm:p-10 flex flex-col justify-center">
            <div className="md:hidden flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 flex items-center justify-center text-white font-bold shadow">
                vE
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900">vExam – Phòng thi</div>
                <div className="text-xs text-slate-500">Hệ thống thi trực tuyến</div>
              </div>
            </div>

            <h1 className="hidden md:block text-2xl font-bold text-slate-900 tracking-tight">Đăng nhập phòng thi</h1>
            <p className="text-sm text-slate-500 mt-1 mb-6">Nhập thông tin thí sinh để bắt đầu</p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Số CCCD / Hộ chiếu</label>
                <input
                  value={cccd}
                  onChange={(e) => setCccd(e.target.value)}
                  required
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                  placeholder="Nhập số CCCD..."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chọn Ca thi</label>
                <select
                  value={sittingId}
                  onChange={(e) => setSittingId(e.target.value)}
                  required
                  className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                >
                  <option value="">-- Chọn ca thi --</option>
                  {sittings.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.exam_name} — {s.name} ({s.status === 'running' ? 'Đang thi' : 'Chờ bắt đầu'})
                    </option>
                  ))}
                </select>
              </div>
              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-rose-700 text-sm">
                  {error}
                </div>
              )}
              <button
                type="submit"
                className="w-full bg-indigo-600 text-white py-2.5 rounded-xl font-semibold text-sm hover:bg-indigo-700 active:scale-[0.99] transition-all shadow-sm shadow-indigo-600/20"
              >
                Vào phòng thi
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  if (sessionData?.status === 'expelled') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-red-50">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md border border-red-200">
          <div className="text-5xl mb-4">🚫</div>
          <h2 className="text-2xl font-bold text-red-700 mb-2">Bạn đã bị đình chỉ thi!</h2>
          <p className="text-sm text-gray-600 mb-2">Bài thi của bạn đã bị khoá do vi phạm quy chế.</p>
          {sessionData?.expel_reason && (
            <p className="text-sm font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-4">
              Lý do: {sessionData.expel_reason}
            </p>
          )}
          <button onClick={handleLogout} className="mt-4 text-sm text-gray-500 hover:underline">Thoát</button>
        </div>
      </div>
    )
  }

  if (submittedScore !== null || sessionData?.status === 'submitted') {
    const finalScore = submittedScore ?? sessionData?.score
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md">
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-2xl font-bold mb-2">Đã hoàn thành bài thi!</h2>
          {finalScore !== null && finalScore !== undefined && (
            <p className="text-lg text-blue-700 font-semibold">Điểm số: {finalScore}</p>
          )}
          <button onClick={handleLogout} className="mt-6 text-sm text-gray-500 hover:underline">Thoát</button>
        </div>
      </div>
    )
  }

  if (!sessionData || sessionData.status === 'waiting') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md">
          <div className="text-4xl mb-4">⏳</div>
          <h2 className="text-xl font-bold mb-2">Đang chờ giám thị duyệt vào phòng thi...</h2>
          <p className="text-sm text-gray-500 mb-4">Phiên: {sessionId?.slice(0, 8)}</p>
          <div className="flex items-center justify-center gap-3">
            <button onClick={loadSession} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">
              Kiểm tra lại
            </button>
            <button onClick={handleLogout} className="border border-slate-300 text-slate-600 px-4 py-2 rounded-lg text-sm hover:bg-slate-50">
              Đăng xuất
            </button>
          </div>
          <WaitingMiniGame />
        </div>
      </div>
    )
  }

  if (sessionData.sitting_status === 'pending') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md">
          <div className="text-4xl mb-4">🕒</div>
          <h2 className="text-xl font-bold mb-2">Đã vào phòng thi: {sessionData.sitting_name}</h2>
          <p className="text-sm text-gray-500 mb-4">
            Đang chờ giám thị bấm <strong>Bắt đầu ca thi</strong>. Đề thi và đồng hồ đếm ngược ({sessionData.duration_minutes} phút) sẽ tự động hiện khi bắt đầu.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button onClick={loadSession} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">
              Kiểm tra lại
            </button>
            <button onClick={handleLogout} className="border border-slate-300 text-slate-600 px-4 py-2 rounded-lg text-sm hover:bg-slate-50">
              Đăng xuất
            </button>
          </div>
          <WaitingMiniGame />
        </div>
      </div>
    )
  }

  if (sessionData.sitting_status === 'paused') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-amber-50">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md border border-amber-200">
          <div className="text-4xl mb-4">⏸️</div>
          <h2 className="text-xl font-bold text-amber-800 mb-2">Ca thi đang tạm dừng</h2>
          <p className="text-sm text-gray-600 mb-4">
            Giám thị đang tạm dừng bài thi để xử lý sự cố. Các câu trả lời của bạn đã được lưu. Vui lòng chờ giám thị tiếp tục.
          </p>
          <button onClick={loadSession} className="bg-amber-600 text-white px-4 py-2 rounded text-sm">
            Kiểm tra lại
          </button>
        </div>
      </div>
    )
  }

  if (sessionData.sitting_status === 'ended') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white p-10 rounded-xl shadow text-center max-w-md">
          <div className="text-4xl mb-4">🏁</div>
          <h2 className="text-xl font-bold mb-2">Ca thi đã kết thúc</h2>
          <p className="text-sm text-gray-500 mb-4">Thời gian làm bài đã hết.</p>
          <button onClick={clearAuth} className="text-sm text-gray-500 hover:underline">Thoát</button>
        </div>
      </div>
    )
  }

  const questions: Question[] = sessionData.questions || []
  const answeredCount = questions.filter((q) => (answers[q.id] || []).some((v) => v.trim() !== '')).length
  const mins = secondsLeft !== null ? Math.floor(secondsLeft / 60) : '--'
  const secs = secondsLeft !== null ? String(secondsLeft % 60).padStart(2, '0') : '--'
  const isLowTime = secondsLeft !== null && secondsLeft < 300

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-6 py-3.5 flex flex-wrap justify-between items-center gap-3 shadow-md">
        <div>
          <div className="font-bold text-lg leading-tight">{sessionData.sitting_name}</div>
          <div className="text-xs text-slate-300">Đã trả lời {answeredCount} / {questions.length} câu</div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`font-mono text-lg px-3.5 py-1.5 rounded-lg font-semibold ${isLowTime ? 'bg-red-600 animate-pulse' : 'bg-slate-800'}`}>
            ⏱ {mins}:{secs}
          </span>
          <button
            onClick={handleSubmit}
            className="bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] transition px-5 py-2 rounded-lg font-semibold shadow-sm min-h-[40px]"
          >
            Nộp bài
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <main className="lg:col-span-3 space-y-5">
          {questions.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 shadow-sm text-center text-slate-500">
              Chưa có câu hỏi trong buổi thi này.
            </div>
          ) : (
            questions.map((q, idx) => (
              <div key={q.id} id={`q-${idx}`} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="font-semibold text-base text-slate-900 leading-relaxed">
                    <span className="text-blue-700 mr-1.5">Câu {idx + 1}:</span>
                    {q.text}
                  </div>
                  <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${
                    q.type === 'essay'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : q.allow_multiple
                      ? 'bg-purple-50 text-purple-700 border border-purple-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}>
                    {q.type === 'essay' ? 'Tự luận' : q.allow_multiple ? 'Chọn nhiều' : 'Chọn 1'}
                  </span>
                </div>
                {q.image_url && (
                <div className="mb-4">
                  {/\.(mp4|webm|mov)(\?.*)?$/i.test(q.image_url) ? (
                    <video src={q.image_url} controls className="max-h-80 rounded border bg-black" />
                  ) : (
                    <img src={q.image_url} alt={`Hình câu ${idx + 1}`} className="max-h-80 rounded border object-contain" />
                  )}
                </div>
              )}
              {q.type === 'essay' ? (
                <textarea
                  rows={5}
                  value={(answers[q.id] || [''])[0]}
                  onChange={(e) => handleEssayChange(q.id, e.target.value)}
                  onBlur={(e) => handleEssayBlur(q.id, e.target.value)}
                  className="w-full border rounded p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Nhập câu trả lời tự luận của bạn tại đây..."
                />
              ) : (
                <div className="space-y-2">
                  {q.options?.map((opt) => {
                    const selected = (answers[q.id] || []).includes(opt.id)
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 p-3 rounded border cursor-pointer ${
                          selected ? 'bg-blue-50 border-blue-500' : 'hover:bg-gray-50'
                        }`}
                      >
                        <input
                          type={q.allow_multiple ? 'checkbox' : 'radio'}
                          name={q.id}
                          checked={selected}
                          onChange={() => handleSelect(q.id, opt.id, Boolean(q.allow_multiple))}
                        />
                        <span>{opt.text}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          ))
        )}
        </main>

        {questions.length > 0 && (
          <aside className="lg:sticky lg:top-20 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-800 mb-3">Danh sách câu hỏi</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const done = (answers[q.id] || []).some((v) => v.trim() !== '')
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => document.getElementById(`q-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className={`h-9 rounded-lg text-xs font-semibold transition border ${
                      done
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 flex justify-between">
              <span>Đã làm: <strong className="text-blue-700">{answeredCount}</strong></span>
              <span>Còn lại: <strong>{questions.length - answeredCount}</strong></span>
            </div>
          </aside>
        )}
      </div>
      {tabWarningOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-md w-full p-6 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-2xl font-bold">!</div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">Cảnh báo rời khỏi màn hình thi</h3>
            <p className="text-sm text-slate-600 mb-5">Bạn vừa chuyển sang tab hoặc cửa sổ khác. Hành vi này đã được hệ thống ghi nhận và gửi tới giám thị.</p>
            <button onClick={() => setTabWarningOpen(false)} className="w-full bg-rose-600 text-white py-2.5 rounded-xl font-semibold text-sm hover:bg-rose-700 transition-colors">
              Tôi đã hiểu và quay lại làm bài
            </button>
          </div>
        </div>
      )}
      {submitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Xác nhận nộp bài thi?</h3>
            <p className="text-sm text-slate-600 mb-5">Sau khi nộp bài, bạn sẽ không thể chỉnh sửa đáp án được nữa.</p>
            <div className="flex gap-3">
              <button onClick={() => setSubmitModalOpen(false)} className="flex-1 border border-slate-200 text-slate-700 py-2.5 rounded-xl font-medium text-sm hover:bg-slate-50">
                Làm tiếp
              </button>
              <button onClick={confirmSubmit} className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl font-semibold text-sm hover:bg-emerald-700 shadow-sm">
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}
      {demoMode && (
        <div className="fixed bottom-3 right-3 z-50 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-lg">
          Chế độ Demo
        </div>
      )}
    </div>
  )
}
