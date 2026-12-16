import { useEffect, useState } from 'react'
import { listExams } from '../api/exams'
import { listCandidates } from '../api/candidates'
import { listSessions } from '../api/monitor'
import { getLicense } from '../api/license'

export default function DashboardPage() {
  const [stats, setStats] = useState({
    currentExams: 0,
    activeExams: 0,
    closedExams: 0,
    candidates: 0,
    activeSessions: 0,
  })
  const [license, setLicense] = useState<any>(null)

  useEffect(() => {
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
      if (licData) setLicense(licData)
    })
  }, [])

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      {license && !license.is_valid && (
        <div className="mb-4 p-4 bg-yellow-50 border border-yellow-300 rounded-lg">
          ⚠️ {license.is_trial
            ? `Đang dùng thử – hết hạn ${new Date(license.trial_expires_at).toLocaleDateString('vi-VN')}`
            : 'Giấy phép không hợp lệ. Vui lòng kích hoạt tại trang Giấy phép.'}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Kỳ thi hiện tại', value: stats.currentExams, color: 'bg-blue-500' },
          { label: 'Kỳ thi đang diễn ra', value: stats.activeExams, color: 'bg-emerald-600' },
          { label: 'Kỳ thi đã kết thúc', value: stats.closedExams, color: 'bg-slate-600' },
          { label: 'Tổng số thí sinh', value: stats.candidates, color: 'bg-green-500' },
          { label: 'Thí sinh đang thi', value: stats.activeSessions, color: 'bg-orange-500' },
        ].map((s) => (
          <div key={s.label} className={`${s.color} text-white rounded-lg p-6 shadow`}>
            <div className="text-3xl font-bold">{s.value}</div>
            <div className="text-sm mt-1 opacity-90">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
