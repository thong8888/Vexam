import { useState, useRef, useEffect } from 'react'

interface DateTimePickerProps {
  value: string // 'YYYY-MM-DDTHH:mm' or ''
  onChange: (val: string) => void
  placeholder?: string
}

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function DateTimePicker({
  value,
  onChange,
  placeholder = 'Chọn ngày & giờ...',
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, right: 0 })
  const ref = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  const parsed = value ? new Date(value) : null
  const [viewYear, setViewYear] = useState(() => (parsed ? parsed.getFullYear() : new Date().getFullYear()))
  const [viewMonth, setViewMonth] = useState(() => (parsed ? parsed.getMonth() : new Date().getMonth()))

  const selectedDate = parsed
    ? `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
    : ''
  const selectedHour = parsed ? parsed.getHours() : 8
  const selectedMinute = parsed ? parsed.getMinutes() : 0

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const firstDay = new Date(viewYear, viewMonth, 1)
  const startOffset = (firstDay.getDay() + 6) % 7 // Monday = 0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  const emit = (dateStr: string, h: number, m: number) => {
    onChange(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
  }

  const pickDay = (day: number) => {
    const dStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    emit(dStr, selectedHour, selectedMinute)
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const displayValue = parsed
    ? `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${parsed.getFullYear()} · ${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`
    : ''

  const toggleOpen = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      setCoords({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      })
    }
    setOpen((o) => !o)
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={toggleOpen}
        className={`w-full min-h-[42px] flex items-center justify-between gap-2 border rounded-xl px-3 py-2 text-sm transition-all ${
          open
            ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20'
            : 'bg-slate-50/70 border-slate-200 hover:bg-white'
        }`}
      >
        <span className={displayValue ? 'text-slate-800 font-medium' : 'text-slate-400'}>
          {displayValue || placeholder}
        </span>
        <svg className="w-4 h-4 text-indigo-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
      </button>

      {open && (
        <div
          style={{ top: coords.top, right: coords.right }}
          className="fixed z-50 w-72 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-4 space-y-3"
        >
          {/* Month navigation */}
          <div className="flex items-center justify-between">
            <button type="button" onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600">
              ‹
            </button>
            <span className="text-xs font-bold text-slate-800">
              Tháng {viewMonth + 1} / {viewYear}
            </span>
            <button type="button" onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600">
              ›
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
            {DAYS.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1
              const dStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const isSelected = selectedDate === dStr
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => pickDay(day)}
                  className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          {/* Time selectors */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Giờ mở:</span>
            <div className="flex items-center gap-1.5">
              <select
                value={selectedHour}
                onChange={(e) => {
                  const base = selectedDate || `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
                  emit(base, Number(e.target.value), selectedMinute)
                }}
                className="border border-slate-200 rounded-lg px-2 py-1 text-xs bg-slate-50 font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
              >
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>{String(h).padStart(2, '0')}</option>
                ))}
              </select>
              <span className="text-slate-400 font-bold">:</span>
              <select
                value={selectedMinute}
                onChange={(e) => {
                  const base = selectedDate || `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
                  emit(base, selectedHour, Number(e.target.value))
                }}
                className="border border-slate-200 rounded-lg px-2 py-1 text-xs bg-slate-50 font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
              >
                {Array.from({ length: 12 }).map((_, idx) => {
                  const m = idx * 5
                  return <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                })}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
