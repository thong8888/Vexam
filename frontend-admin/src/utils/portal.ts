export type PortalKey = 'admin' | 'hoidong' | 'giamthi'

export interface PortalConfig {
  key: PortalKey
  basePath: `/${PortalKey}`
  title: string
  shortTitle: string
  roleLabel: string
  allowedRoles: string[]
  theme: {
    glowTop: string
    glowBottom: string
    panelGradient: string
    subText: string
    button: string
    ring: string
    badge: string
    pill: string
  }
}

export const PORTALS: Record<PortalKey, PortalConfig> = {
  admin: {
    key: 'admin',
    basePath: '/admin',
    title: 'Quản trị hệ thống',
    shortTitle: 'vExam Admin',
    roleLabel: 'Quản trị viên',
    allowedRoles: ['super_admin', 'admin'],
    theme: {
      glowTop: 'bg-indigo-600/20',
      glowBottom: 'bg-violet-600/20',
      panelGradient: 'from-indigo-600/90 via-violet-700/90 to-slate-900',
      subText: 'text-indigo-100/80',
      button: 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20',
      ring: 'focus:ring-indigo-500/20 focus:border-indigo-500',
      badge: 'from-indigo-600 to-violet-600',
      pill: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
  },
  hoidong: {
    key: 'hoidong',
    basePath: '/hoidong',
    title: 'Hội đồng thi',
    shortTitle: 'vExam Hội đồng',
    roleLabel: 'Hội đồng thi',
    allowedRoles: ['super_admin', 'admin', 'proctor'],
    theme: {
      glowTop: 'bg-emerald-600/20',
      glowBottom: 'bg-teal-600/20',
      panelGradient: 'from-emerald-600/90 via-teal-700/90 to-slate-900',
      subText: 'text-emerald-100/80',
      button: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20',
      ring: 'focus:ring-emerald-500/20 focus:border-emerald-500',
      badge: 'from-emerald-600 to-teal-600',
      pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
  },
  giamthi: {
    key: 'giamthi',
    basePath: '/giamthi',
    title: 'Giám thị phòng thi',
    shortTitle: 'vExam Giám thị',
    roleLabel: 'Giám thị',
    allowedRoles: ['super_admin', 'admin', 'room_proctor'],
    theme: {
      glowTop: 'bg-amber-500/20',
      glowBottom: 'bg-orange-600/20',
      panelGradient: 'from-amber-600/90 via-orange-700/90 to-slate-900',
      subText: 'text-amber-100/80',
      button: 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20',
      ring: 'focus:ring-amber-500/20 focus:border-amber-500',
      badge: 'from-amber-500 to-orange-600',
      pill: 'bg-amber-50 text-amber-800 border-amber-200',
    },
  },
}

export const PORTAL_KEYS: PortalKey[] = ['admin', 'hoidong', 'giamthi']

export function getPortalFromPath(pathname: string): PortalConfig {
  if (pathname.startsWith('/hoidong')) return PORTALS.hoidong
  if (pathname.startsWith('/giamthi')) return PORTALS.giamthi
  return PORTALS.admin
}
