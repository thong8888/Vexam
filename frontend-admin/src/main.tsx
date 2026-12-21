import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient'
import App from './App'
import './index.css'

// Localize native HTML5 validation tooltips to Vietnamese
document.addEventListener(
  'invalid',
  (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    if (!el || typeof el.setCustomValidity !== 'function') return
    if (el.validity.valueMissing) {
      el.setCustomValidity('Vui lòng điền vào trường này.')
    } else if (el.validity.typeMismatch) {
      el.setCustomValidity('Giá trị không đúng định dạng.')
    } else if (el.validity.patternMismatch) {
      el.setCustomValidity('Dữ liệu chưa đúng định dạng yêu cầu.')
    }
  },
  true
)

document.addEventListener(
  'input',
  (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    if (el && typeof el.setCustomValidity === 'function') {
      el.setCustomValidity('')
    }
  },
  true
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>
)
