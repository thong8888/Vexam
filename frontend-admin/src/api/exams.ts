import client from './client'

export const listExams = () => client.get('/admin/exams')
export const createExam = (data: { name: string; description?: string }) =>
  client.post('/admin/exams', data)
export const updateExam = (id: string, data: object) => client.patch(`/admin/exams/${id}`, data)
export const deleteExam = (id: string) => client.delete(`/admin/exams/${id}`)

export const listSittings = (examId: string) => client.get(`/admin/exams/${examId}/sittings`)
export const createSitting = (examId: string, data: object) =>
  client.post(`/admin/exams/${examId}/sittings`, data)
export const deleteSitting = (examId: string, sittingId: string) =>
  client.delete(`/admin/exams/${examId}/sittings/${sittingId}`)

export const getQuestions = (examId: string, sittingId: string) =>
  client.get(`/admin/exams/${examId}/sittings/${sittingId}/questions`)
export const saveQuestions = (examId: string, sittingId: string, questions: object[]) =>
  client.put(`/admin/exams/${examId}/sittings/${sittingId}/questions`, questions)
export const uploadQuestionImage = (file: File) => {
  const form = new FormData()
  form.append('file', file)
  return client.post('/admin/exams/questions/upload-image', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}
export const importQuestionPackage = (file: File) => {
  const form = new FormData()
  form.append('file', file)
  return client.post('/admin/exams/questions/import-package', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
