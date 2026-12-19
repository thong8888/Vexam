/*
 * From Uiverse.io by hatim_6360 - https://uiverse.io/hatim_6360/strong-earwig-48
 * MIT License, Copyright (c) hatim_6360 (Hatim Fatih)
 */
interface ThemeSwitchProps {
  darkMode: boolean
  onToggle: () => void
  label?: string
}

export default function ThemeSwitch({ darkMode, onToggle, label = 'Giao diện' }: ThemeSwitchProps) {
  return (
    <label className="relative inline-flex items-center cursor-pointer select-none">
      <input
        className="sr-only peer"
        type="checkbox"
        checked={darkMode}
        onChange={onToggle}
      />
      <div className="w-16 h-8 rounded-full bg-gradient-to-r from-yellow-300 to-orange-400 peer-checked:from-blue-400 peer-checked:to-indigo-500 transition-all duration-500 after:content-['☀️'] after:absolute after:top-1 after:left-1 after:bg-white after:rounded-full after:h-6 after:w-6 after:flex after:items-center after:justify-center after:transition-all after:duration-500 peer-checked:after:translate-x-8 peer-checked:after:content-['🌙'] after:shadow-md after:text-sm" />
      {label && <span className="ml-2.5 text-xs font-medium text-slate-300">{label}</span>}
    </label>
  )
}
