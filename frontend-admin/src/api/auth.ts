import client from './client'

export const login = (username: string, password: string) =>
  client.post('/admin/auth/login', { username, password })

export const getMe = () => client.get('/admin/auth/me')

export const changePassword = (old_password: string, new_password: string) =>
  client.post('/admin/auth/change-password', { old_password, new_password })

export const logout = () => client.post('/admin/auth/logout')
