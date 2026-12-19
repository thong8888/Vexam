/*
 * From Uiverse.io by andrew-manzyk - https://uiverse.io/andrew-manzyk/ancient-turtle-91
 * MIT License, Copyright (c) andrew-manzyk (Andrew Manzyk)
 */
import type { ChangeEvent } from 'react'

interface StrokeCheckboxProps {
  checked: boolean
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
  label?: string
  className?: string
}

export default function StrokeCheckbox({ checked, onChange, label, className = '' }: StrokeCheckboxProps) {
  return (
    <label className={`uiverse-checkbox ${className}`}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <div className="uiverse-checkmark">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
          <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1.5" y="1.5" width="21" height="21" rx="5" ry="5" strokeWidth="3" />
            <polyline points="7 10 12 16 22 2" strokeWidth="4" />
          </g>
        </svg>
        {label && <span>{label}</span>}
      </div>
    </label>
  )
}
