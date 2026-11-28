import axios from 'axios'
import { useExamAuth } from './stores/auth'

const client = axios.create({ baseURL: '/api', timeout: 15000 })

client.interceptors.request.use((config) => {
  const token = useExamAuth.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default client
