import client from './client'

export const listAccounts = () => client.get('/admin/accounts')
export const createAccount = (data: {
  username: string
  password: string
  full_name: string
  role: string
}) => client.post('/admin/accounts', data)
export const updateAccount = (
  id: string,
  data: { full_name?: string; is_active?: boolean; password?: string },
) => client.patch(`/admin/accounts/${id}`, data)
export const deleteAccount = (id: string) => client.delete(`/admin/accounts/${id}`)
