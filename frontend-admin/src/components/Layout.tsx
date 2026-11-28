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
    <div className="flex h-screen">
      {/* Sidebar */}
      <aside className="w-56 bg-blue-900 text-white flex flex-col">
        <div className="p-4 border-b border-blue-700">
          <div className="text-xl font-bold">vExam</div>
          <div className="text-xs text-blue-200 mt-0.5">{portal.title}</div>
        </div>
        <nav className="flex-1 py-4">
          {navItems.map((item) => {
            const to = item.path ? `${portal.basePath}/${item.path}` : portal.basePath
            return (
              <NavLink
                key={to}
                to={to}
                end={item.end}
                className={({ isActive }) =>
                  `block px-4 py-2 hover:bg-blue-700 transition-colors ${isActive ? 'bg-blue-700 font-semibold' : ''}`
                }
              >
                {item.label}
              </NavLink>
            )
          })}
        </nav>
        <div className="p-4 border-t border-blue-700 text-sm">
          <div className="font-medium truncate">{username}</div>
          <div className="text-xs text-blue-200 mb-2">{role || portal.roleLabel}</div>
          <button onClick={handleLogout} className="text-red-300 hover:text-red-100">
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto bg-gray-50">
        <Outlet />
      </main>
    </div>
  )
}
