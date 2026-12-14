import client from './client'

export const listSessions = (sittingId?: string, roomName?: string) => {
  const params: Record<string, string> = {}
  if (sittingId) params.sitting_id = sittingId
  if (roomName) params.room_name = roomName
  return client.get('/admin/monitor/sessions', { params })
}
export const admitCandidate = (sessionId: string) =>
  client.post(`/admin/monitor/sessions/${sessionId}/admit`)
export const expelCandidate = (sessionId: string, reason: string) =>
  client.post(`/admin/monitor/sessions/${sessionId}/expel`, { reason })
export const deductCandidate = (sessionId: string, points: number, reason: string) =>
  client.post(`/admin/monitor/sessions/${sessionId}/deduct`, { points, reason })
export const getShowScore = () => client.get('/admin/monitor/show-score')
export const setShowScore = (show_score: boolean) => client.post('/admin/monitor/show-score', { show_score })
export const gradeSession = (sessionId: string, score: number) =>
  client.post(`/admin/monitor/sessions/${sessionId}/grade`, { score })
export const startSitting = (sittingId: string) =>
  client.post(`/admin/monitor/sittings/${sittingId}/start`)
export const pauseSitting = (sittingId: string) =>
  client.post(`/admin/monitor/sittings/${sittingId}/pause`)
export const resumeSitting = (sittingId: string) =>
  client.post(`/admin/monitor/sittings/${sittingId}/resume`)
export const extendSitting = (sittingId: string, minutes: number) =>
  client.post(`/admin/monitor/sittings/${sittingId}/extend`, { minutes })
export const endSitting = (sittingId: string) =>
  client.post(`/admin/monitor/sittings/${sittingId}/end`)
export const assignCandidatesToSitting = (sittingId: string, roomNames?: string[]) =>
  client.post(
    `/admin/monitor/sittings/${sittingId}/assign-candidates`,
    roomNames && roomNames.length > 0 ? { room_names: roomNames } : {},
  )
