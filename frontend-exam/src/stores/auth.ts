import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ExamAuthState {
  token: string | null
  sessionId: string | null
  setAuth: (token: string, sessionId: string) => void
  clearAuth: () => void
}

export const useExamAuth = create<ExamAuthState>()(
  persist(
    (set) => ({
      token: null,
      sessionId: null,
      setAuth: (token, sessionId) => set({ token, sessionId }),
      clearAuth: () => set({ token: null, sessionId: null }),
    }),
    { name: 'vexam-candidate-auth' }
  )
)
