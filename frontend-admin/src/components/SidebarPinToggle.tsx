/*
 * From Uiverse.io by fajar_5006 - https://uiverse.io/fajar_5006/nervous-monkey-50
 * MIT License, Copyright (c) fajar_5006 (Fajar Setiawan)
 */
interface SidebarPinToggleProps {
  pinned: boolean
  onToggle: () => void
}

export default function SidebarPinToggle({ pinned, onToggle }: SidebarPinToggleProps) {
  return (
    <label className="cursor-pointer group shrink-0" title={pinned ? 'Bỏ ghim thanh menu' : 'Ghim mở thanh menu'}>
      <input type="checkbox" className="hidden" checked={pinned} onChange={onToggle} />
      <svg
        strokeWidth="3"
        viewBox="0 0 32 32"
        className="block w-7 h-7 fill-none stroke-slate-300 group-hover:stroke-white overflow-hidden"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g className="origin-center group-has-[:checked]:rotate-45 transition-transform duration-300 ease-out">
          <circle
            cx="4"
            cy="4"
            r="2"
            className="group-hover:translate-x-3 transition-transform group-has-[:checked]:hidden"
          />
          <circle cx="16" cy="4" r="2" />
          <circle
            cx="28"
            cy="4"
            r="2"
            className="group-hover:translate-y-3 transition-transform group-has-[:checked]:hidden"
          />

          <circle cx="4" cy="16" r="2" />
          <circle cx="16" cy="16" r="2" />
          <circle cx="28" cy="16" r="2" />

          <circle
            cx="4"
            cy="28"
            r="2"
            className="group-hover:-translate-y-3 transition-transform group-has-[:checked]:hidden"
          />
          <circle cx="16" cy="28" r="2" />
          <circle
            cx="28"
            cy="28"
            r="2"
            className="group-hover:-translate-x-3 transition-transform group-has-[:checked]:hidden"
          />
        </g>
      </svg>
    </label>
  )
}
