import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from './stores/auth'
import { PORTAL_KEYS, PORTALS, getPortalFromPath } from './utils/portal'
import LoginPage from './pages/Login'
import DashboardPage from './pages/Dashboard'
import ExamsPage from './pages/Exams'
import CandidatesPage from './pages/Candidates'
import RoomsPage from './pages/Rooms'
import QuestionsPage from './pages/Questions'
import OrganizePage from './pages/Organize'
import MonitorPage from './pages/Monitor'
import AccountsPage from './pages/Accounts'
import LicensePage from './pages/License'
import SystemHealthPage from './pages/SystemHealth'
import SecurityPage from './pages/Security'
import Layout from './components/Layout'
import UiDialogHost from './components/UiDialog'

function RequireAuth({ children }: { children: JSX.Element }) {
  const token = useAuthStore((s) => s.token)
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)
  return token ? children : <Navigate to={`${portal.basePath}/login`} replace />
}

export default function App() {
  const [demoMode, setDemoMode] = useState(false)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d?.demo_mode) setDemoMode(true)
      })
      .catch(() => {})
  }, [])

  return (
    <>
      <UiDialogHost />
      {demoMode && (
        <div className="fixed bottom-3 right-3 z-50 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-lg">
          Chế độ Demo
        </div>
      )}
      <BrowserRouter>
      <Routes>
        {PORTAL_KEYS.map((key) => {
          const base = PORTALS[key].basePath
          return [
            <Route key={`${key}-login`} path={`${base}/login`} element={<LoginPage />} />,
            <Route
              key={`${key}-root`}
              path={base}
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route index element={<DashboardPage />} />
              {(key === 'admin' || key === 'hoidong') && (
                <Route path="exams" element={<ExamsPage />} />
              )}
              {key === 'admin' && (
                <Route path="candidates" element={<CandidatesPage />} />
              )}
              {(key === 'admin' || key === 'hoidong') && (
                <Route path="rooms" element={<RoomsPage />} />
              )}
              {(key === 'admin' || key === 'hoidong') && (
                <Route path="questions" element={<QuestionsPage />} />
              )}
              {(key === 'admin' || key === 'hoidong') && (
                <Route path="organize" element={<OrganizePage />} />
              )}
              <Route path="monitor" element={<MonitorPage />} />
              {key === 'admin' && (
                <Route path="accounts" element={<AccountsPage />} />
              )}
              {key === 'admin' && (
                <Route path="license" element={<LicensePage />} />
              )}
              {key === 'admin' && (
                <Route path="system" element={<SystemHealthPage />} />
              )}
              <Route path="security" element={<SecurityPage />} />
              <Route path="*" element={<Navigate to={base} replace />} />
            </Route>,
          ]
        })}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BrowserRouter>
    </>
  )
}
