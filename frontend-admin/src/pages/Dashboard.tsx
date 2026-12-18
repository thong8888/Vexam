import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listExams } from '../api/exams'
import { listCandidates } from '../api/candidates'
import { listSessions } from '../api/monitor'
import { getLicense } from '../api/license'
import { getPortalFromPath } from '../utils/portal'

export default function DashboardPage() {
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    currentExams: 0,
    activeExams: 0,
    closedExams: 0,
    candidates: 0,
    activeSessions: 0,
  })
  const [recentExams, setRecentExams] = useState<any[]>([])
  const [license, setLicense] = useState<any>(null)

  useEffect(() => {
    setLoading(true)
    Promise.allSettled([
      listExams(),
      listCandidates(),
      listSessions(),
      getLicense(),
    ]).then(([examsRes, candidatesRes, sessionsRes, licRes]) => {
      const examsData = examsRes.status === 'fulfilled' ? examsRes.value.data : []
      const candidatesData = candidatesRes.status === 'fulfilled' ? candidatesRes.value.data : []
      const sessionsData = sessionsRes.status === 'fulfilled' ? sessionsRes.value.data : []
      const licData = licRes.status === 'fulfilled' ? licRes.value.data : null

      const currentExams = examsData.filter((e: any) => e.status !== 'closed').length
      const activeExams = examsData.filter((e: any) => e.status === 'active').length
      const closedExams = examsData.filter((e: any) => e.status === 'closed').length
      const active = sessionsData.filter((s: any) => s.status === 'active').length
      setStats({
        currentExams,
        activeExams,
        closedExams,
        candidates: candidatesData.length,
        activeSessions: active,
      })
      setRecentExams(examsData.filter((e: any) => e.status !== 'closed').slice(0, 5))
      if (licData) setLicense(licData)
      setLoading(false)
    })
  }, [])

  const cards = [
    {
      label: 'Kỳ thi hiện tại',
      value: stats.currentExams,
      iconBg: 'bg-indigo-50 text-indigo-600',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
      ),
    },
    {
      label: 'Kỳ thi đang diễn ra',
      value: stats.activeExams,
      iconBg: 'bg-emerald-50 text-emerald-600',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <circle cx="12" cy="12" r="10" />
          <polygon points="10 8 16 12 10 16 10 8" />
        </svg>
      ),
    },
    {
      label: 'Kỳ thi đã kết thúc',
      value: stats.closedExams,
      iconBg: 'bg-slate-100 text-slate-600',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      label: 'Tổng số thí sinh',
      value: stats.candidates,
      iconBg: 'bg-sky-50 text-sky-600',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
    {
      label: 'Thí sinh đang thi',
      value: stats.activeSessions,
      iconBg: 'bg-amber-50 text-amber-600',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <rect width="20" height="14" x="2" y="3" rx="2" />
          <path d="M8 21h8" />
          <path d="M12 17v4" />
        </svg>
      ),
    },
  ]

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tổng quan hệ thống</h1>
          <p className="text-sm text-slate-500 mt-0.5">Theo dõi nhanh tình hình kỳ thi và thí sinh</p>
        </div>
        <Link
          to={`${portal.basePath}/monitor`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-600/20 self-start"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
          Mở Giám sát trực tiếp
        </Link>
      </div>

      {license && !license.is_valid && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-sm text-amber-900">
          <svg className="w-5 h-5 text-amber-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
          <span>
            {license.is_trial
              ? `Đang dùng thử – hết hạn ${new Date(license.trial_expires_at).toLocaleDateString('vi-VN')}`
              : 'Giấy phép không hợp lệ. Vui lòng kích hoạt tại trang Giấy phép.'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {cards.map((s) => (
          <div
            key={s.label}
            className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-slate-500">{s.label}</span>
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${s.iconBg}`}>
                {s.icon}
              </div>
            </div>
            {loading ? (
              <div className="h-8 w-16 bg-slate-100 rounded-lg animate-pulse" />
            ) : (
              <div className="text-3xl font-bold tracking-tight text-slate-900">{s.value}</div>
            )}
          </div>
        ))}
      </div>

      {/* Active / Upcoming Exams */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Kỳ thi hiện tại</h2>
          {portal.key !== 'giamthi' && (
            <Link to={`${portal.basePath}/exams`} className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              Xem tất cả →
            </Link>
          )}
        </div>
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : recentExams.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Chưa có kỳ thi nào đang mở.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentExams.map((exam) => (
              <div key={exam.id} className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{exam.name}</div>
                  {exam.description && (
                    <div className="text-xs text-slate-500 truncate mt-0.5">{exam.description}</div>
                  )}
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${
                    exam.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {exam.status === 'active' ? 'Đang diễn ra' : 'Chưa bắt đầu'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
