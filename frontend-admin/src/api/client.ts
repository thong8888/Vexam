import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import { getPortalFromPath } from '../utils/portal'

const client = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

client.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      useAuthStore.getState().clearAuth()
      const portal = getPortalFromPath(window.location.pathname)
      window.location.href = `${portal.basePath}/login`
    }
    return Promise.reject(err)
  }
)

export default client
