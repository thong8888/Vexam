import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/auth'
import { logout } from '../api/auth'
import { getPortalFromPath, PortalKey } from '../utils/portal'

interface NavItem {
  path: string
  label: string
  end?: boolean
  portals: PortalKey[]
}

const ALL_NAV_ITEMS: NavItem[] = [
  { path: '', label: '📊 Dashboard', end: true, portals: ['admin', 'hoidong', 'giamthi'] },
  { path: 'exams', label: '📝 Kỳ thi', portals: ['admin', 'hoidong'] },
  { path: 'candidates', label: '👥 Thí sinh', portals: ['admin'] },
  { path: 'rooms', label: '🏫 Phòng thi', portals: ['admin', 'hoidong'] },
  { path: 'questions', label: '📋 Nạp đề thi', portals: ['admin', 'hoidong'] },
  { path: 'organize', label: '🏛️ Tổ chức thi', portals: ['admin', 'hoidong'] },
  { path: 'monitor', label: '🖥️ Giám sát', portals: ['admin', 'hoidong', 'giamthi'] },
  { path: 'accounts', label: '👤 Tài khoản', portals: ['admin'] },
  { path: 'license', label: '🔑 Giấy phép', portals: ['admin'] },
]

export default function Layout() {
  const { username, role, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const portal = getPortalFromPath(location.pathname)

  const navItems = ALL_NAV_ITEMS.filter((item) => item.portals.includes(portal.key))

  const handleLogout = async () => {
    try { await logout() } catch {}
    clearAuth()
    navigate(`${portal.basePath}/login`)
  }

  return (
    <div className="flex h-screen bg-slate-50 font-sans antialiased text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 shrink-0">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center font-bold text-white shadow-md">
            vE
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight text-white">vExam</div>
            <div className="text-xs text-slate-400">{portal.title}</div>
          </div>
        </div>
        <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const to = item.path ? `${portal.basePath}/${item.path}` : portal.basePath
            return (
              <NavLink
                key={to}
                to={to}
                end={item.end}
                className={({ isActive }) =>
                  `mx-3 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-bold uppercase">
              {(username || 'A')[0]}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">{username}</div>
              <div className="text-xs text-slate-400 truncate">{role || portal.roleLabel}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors"
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto bg-slate-50">
        <Outlet />
      </main>
    </div>
  )
}
