import client from './client'

export const listCandidates = (skip = 0, limit = 100) =>
  client.get('/admin/candidates', { params: { skip, limit } })
export const createCandidate = (data: object) => client.post('/admin/candidates', data)
export const updateCandidate = (id: string, data: object) =>
  client.patch(`/admin/candidates/${id}`, data)
export const deleteCandidate = (id: string) => client.delete(`/admin/candidates/${id}`)
export const importCandidatesExcel = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return client.post<{ imported: number; skipped: number; errors: string[] }>(
    '/admin/candidates/import',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  )
}
