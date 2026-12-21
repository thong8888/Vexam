/*
 * Sidebar nav adapted from Uiverse.io by 3bdel3ziz-T - https://uiverse.io/3bdel3ziz-T/curly-duck-62
 * MIT License, Copyright (c) 3bdel3ziz-T (3bdel3zizT)
 */
import { useState } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/auth'
import { logout } from '../api/auth'
import { getPortalFromPath, PortalKey } from '../utils/portal'
import ThemeSwitch from './ThemeSwitch'
import ProfileCard from './ProfileCard'
import SidebarPinToggle from './SidebarPinToggle'
import SupportTooltip from './SupportTooltip'
import { queryClient } from '../lib/queryClient'

type IconName =
  | 'dashboard'
  | 'exams'
  | 'candidates'
  | 'rooms'
  | 'questions'
  | 'organize'
  | 'monitor'
  | 'accounts'
  | 'license'
  | 'system'

function NavIcon({ name }: { name: IconName }) {
  const cls = 'w-[18px] h-[18px] shrink-0'
  switch (name) {
    case 'dashboard':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect width="7" height="9" x="3" y="3" rx="1.5" />
          <rect width="7" height="5" x="14" y="3" rx="1.5" />
          <rect width="7" height="9" x="14" y="12" rx="1.5" />
          <rect width="7" height="5" x="3" y="16" rx="1.5" />
        </svg>
      )
    case 'exams':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h5" />
        </svg>
      )
    case 'candidates':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    case 'rooms':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M5 21V7l7-4 7 4v14" />
          <path d="M9 21v-6h6v6" />
        </svg>
      )
    case 'questions':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect width="8" height="4" x="8" y="2" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="M9 12h6" />
          <path d="M9 16h6" />
        </svg>
      )
    case 'organize':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
      )
    case 'monitor':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect width="20" height="14" x="2" y="3" rx="2" />
          <path d="M8 21h8" />
          <path d="M12 17v4" />
        </svg>
      )
    case 'accounts':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M20 21a8 8 0 1 0-16 0" />
        </svg>
      )
    case 'license':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7.5" cy="15.5" r="5.5" />
          <path d="m21 2-9.6 9.6" />
          <path d="m15.5 7.5 3 3L22 7l-3-3" />
        </svg>
      )
    case 'system':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      )
  }
}

interface NavItem {
  path: string
  label: string
  icon: IconName
  end?: boolean
  portals: PortalKey[]
}

const ALL_NAV_ITEMS: NavItem[] = [
  { path: '', label: 'Dashboard', icon: 'dashboard', end: true, portals: ['admin', 'hoidong', 'giamthi'] },
  { path: 'exams', label: 'Kỳ thi', icon: 'exams', portals: ['admin', 'hoidong'] },
  { path: 'candidates', label: 'Thí sinh', icon: 'candidates', portals: ['admin'] },
  { path: 'rooms', label: 'Phòng thi', icon: 'rooms', portals: ['admin', 'hoidong'] },
  { path: 'questions', label: 'Nạp đề thi', icon: 'questions', portals: ['admin', 'hoidong'] },
  { path: 'organize', label: 'Tổ chức thi', icon: 'organize', portals: ['admin', 'hoidong'] },
  { path: 'monitor', label: 'Giám sát', icon: 'monitor', portals: ['admin', 'hoidong', 'giamthi'] },
  { path: 'accounts', label: 'Tài khoản', icon: 'accounts', portals: ['admin'] },
  { path: 'system', label: 'Giám sát Hệ thống', icon: 'system', portals: ['admin'] },
]

export default function Layout() {
  const { username, role, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [sidebarPinned, setSidebarPinned] = useState(() => localStorage.getItem('vexam_sidebar_pinned') === 'true')
  const [sidebarHovered, setSidebarHovered] = useState(false)
  const isExpanded = sidebarPinned || sidebarHovered || mobileOpen

  const toggleSidebarPin = () => {
    setSidebarPinned((prev) => {
      const next = !prev
      localStorage.setItem('vexam_sidebar_pinned', String(next))
      return next
    })
  }
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('vexam_admin_theme')
    if (saved === 'dark' || saved === 'light') return saved === 'dark'
    const hour = new Date().getHours()
    return hour >= 18 || hour < 6
  })

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev
      localStorage.setItem('vexam_admin_theme', next ? 'dark' : 'light')
      return next
    })
  }

  const navItems = ALL_NAV_ITEMS.filter((item) => item.portals.includes(portal.key))

  const handleLogout = async () => {
    try { await logout() } catch {}
    queryClient.clear()
    clearAuth()
    navigate(`${portal.basePath}/login`)
  }

  return (
    <div className={`flex h-screen bg-slate-50 font-sans antialiased text-slate-900 ${darkMode ? 'vexam-dark' : ''}`}>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        onClick={() => { if (!isExpanded) setSidebarPinned(true) }}
        className={`fixed inset-y-0 left-0 z-40 w-64 ${isExpanded ? 'lg:w-64' : 'lg:w-20'} flex flex-col border-r shrink-0 transition-all duration-300 lg:static lg:translate-x-0 ${
          darkMode
            ? 'bg-[#0b0f19] text-slate-100 border-slate-800/80'
            : 'bg-slate-50 text-slate-800 border-slate-200/80'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className={`px-4 py-5 border-b flex items-center ${isExpanded ? 'justify-between' : 'justify-center'} gap-3 ${
          darkMode ? 'border-slate-800/80' : 'border-slate-200/80'
        }`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/20 shrink-0">
              vE
            </div>
            {isExpanded && (
              <div className="min-w-0">
                <div className={`text-base font-bold tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>vExam</div>
                <div className={`text-xs truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{portal.title}</div>
              </div>
            )}
          </div>
          {isExpanded && (
            <div className="hidden lg:block">
              <SidebarPinToggle pinned={sidebarPinned} onToggle={toggleSidebarPin} />
            </div>
          )}
        </div>

        <nav className="flex-1 py-4 px-3 overflow-y-auto">
          <div className={`rounded-2xl border p-1.5 space-y-1 ${
            darkMode
              ? 'border-slate-800 bg-[#111827] shadow-md shadow-black/20'
              : 'border-slate-200/80 bg-white shadow-xs'
          }`}>
            {navItems.map((item) => {
              const to = item.path ? `${portal.basePath}/${item.path}` : portal.basePath
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center ${isExpanded ? 'gap-3 px-3.5' : 'justify-center px-0'} py-2.5 rounded-xl text-sm font-medium ease-in-out duration-300 ${
                      isActive
                        ? darkMode
                          ? 'bg-slate-800/90 text-blue-400 border border-blue-400/30 shadow-lg'
                          : 'bg-indigo-50/90 text-indigo-600 border border-indigo-200 shadow-sm'
                        : darkMode
                          ? 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-blue-400'
                          : 'text-slate-600 border border-transparent hover:bg-slate-100/80 hover:text-indigo-600'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`inline-flex items-center justify-center ease-in-out duration-300 ${
                          isActive ? 'scale-125 text-blue-400' : 'group-hover:scale-125 group-hover:text-blue-400'
                        }`}
                      >
                        <NavIcon name={item.icon} />
                      </span>
                      {isExpanded && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        </nav>

        <div className={`relative p-4 border-t space-y-3 ${
          darkMode ? 'border-slate-800/80 bg-[#0b0f19]' : 'border-slate-200/80 bg-slate-50'
        }`}>
          {profileOpen && isExpanded && (
            <div className="absolute bottom-full left-3 right-3 mb-2 z-50">
              <ProfileCard
                username={username || 'admin'}
                role={role || portal.roleLabel}
                showSystemLink={portal.key === 'admin'}
                onProfileClick={() => { setProfileOpen(false); navigate(`${portal.basePath}/security`) }}
                onSystemClick={() => { setProfileOpen(false); navigate(`${portal.basePath}/system`) }}
                onLogout={() => { setProfileOpen(false); handleLogout() }}
              />
            </div>
          )}
          {isExpanded && (
            <>
              <div className="flex items-center justify-between">
                <ThemeSwitch darkMode={darkMode} onToggle={toggleDarkMode} label={darkMode ? 'Chế độ tối' : 'Chế độ sáng'} />
              </div>
              <SupportTooltip />
            </>
          )}
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className={`w-full flex items-center ${isExpanded ? 'gap-3 p-2 -mx-2' : 'justify-center p-2'} rounded-xl hover:bg-slate-800/70 transition-colors cursor-pointer text-left`}
          >
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/20 text-indigo-300 flex items-center justify-center text-xs font-bold uppercase shrink-0">
              {(username || 'A')[0]}
            </div>
            {isExpanded && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white truncate">{username}</div>
                  <div className="text-xs text-slate-400 truncate">{role || portal.roleLabel}</div>
                </div>
                <svg className={`w-4 h-4 text-slate-400 transition-transform ${profileOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <polyline points="18 15 12 9 6 15" />
                </svg>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Mở menu"
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <line x1="3" x2="21" y1="6" y2="6" />
              <line x1="3" x2="21" y1="12" y2="12" />
              <line x1="3" x2="21" y1="18" y2="18" />
            </svg>
          </button>
          <span className="font-semibold text-slate-900 text-sm">{portal.title}</span>
          <div className="w-9" />
        </header>
        <main className="flex-1 overflow-auto bg-slate-50">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
