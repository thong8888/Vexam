import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getPortalFromPath } from '../utils/portal'

interface AuthState {
  token: string | null
  role: string | null
  username: string | null
  setAuth: (token: string, role: string, username: string) => void
  clearAuth: () => void
}

const portalKey = typeof window !== 'undefined' ? getPortalFromPath(window.location.pathname).key : 'admin'

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      role: null,
      username: null,
      setAuth: (token, role, username) => set({ token, role, username }),
      clearAuth: () => set({ token: null, role: null, username: null }),
    }),
    { name: `vexam-${portalKey}-auth` }
  )
)
