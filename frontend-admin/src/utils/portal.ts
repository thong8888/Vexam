export type PortalKey = 'admin' | 'hoidong' | 'giamthi'

export interface PortalConfig {
  key: PortalKey
  basePath: `/${PortalKey}`
  title: string
  shortTitle: string
  roleLabel: string
  allowedRoles: string[]
}

export const PORTALS: Record<PortalKey, PortalConfig> = {
  admin: {
    key: 'admin',
    basePath: '/admin',
    title: 'Quản trị hệ thống',
    shortTitle: 'vExam Admin',
    roleLabel: 'Quản trị viên',
    allowedRoles: ['super_admin', 'admin'],
  },
  hoidong: {
    key: 'hoidong',
    basePath: '/hoidong',
    title: 'Hội đồng thi',
    shortTitle: 'vExam Hội đồng',
    roleLabel: 'Hội đồng thi',
    allowedRoles: ['super_admin', 'admin', 'proctor'],
  },
  giamthi: {
    key: 'giamthi',
    basePath: '/giamthi',
    title: 'Giám thị phòng thi',
    shortTitle: 'vExam Giám thị',
    roleLabel: 'Giám thị',
    allowedRoles: ['super_admin', 'admin', 'room_proctor'],
  },
}

export const PORTAL_KEYS: PortalKey[] = ['admin', 'hoidong', 'giamthi']

export function getPortalFromPath(pathname: string): PortalConfig {
  if (pathname.startsWith('/hoidong')) return PORTALS.hoidong
  if (pathname.startsWith('/giamthi')) return PORTALS.giamthi
  return PORTALS.admin
}
