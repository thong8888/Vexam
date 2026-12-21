import axios from 'axios'
import { useAuthStore } from '../stores/auth'
import { getPortalFromPath } from '../utils/portal'
import { notifyRateLimitIfNeeded } from '../lib/queryClient'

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
    if (err.message === 'Network Error') {
      err.message = 'Không thể kết nối tới máy chủ (lỗi mạng)'
    } else if (err.code === 'ECONNABORTED' || String(err.message || '').includes('timeout')) {
      err.message = 'Yêu cầu quá thời gian chờ, vui lòng thử lại'
    } else if (err.response?.status === 413) {
      err.message = 'Tệp tải lên vượt quá dung lượng cho phép'
    } else if (err.response?.status === 429) {
      err.message = 'Gửi quá nhiều yêu cầu, vui lòng đợi một lát'
      notifyRateLimitIfNeeded(err)
    } else if (err.response?.status >= 500) {
      err.message = 'Máy chủ đang gặp sự cố, vui lòng thử lại sau'
    }
    return Promise.reject(err)
  }
)

export default client
