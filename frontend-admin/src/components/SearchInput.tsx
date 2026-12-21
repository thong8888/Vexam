/*
 * From Uiverse.io by Harsha2lucky - https://uiverse.io/Harsha2lucky/lovely-firefox-67
 * MIT License, Copyright (c) Harsha2lucky
 */
interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  id?: string
}

export default function SearchInput({
  value,
  onChange,
  placeholder = 'Tìm kiếm...',
  id = 'uiverse-search',
}: SearchInputProps) {
  return (
    <div className="uiverse-search-form">
      <label htmlFor={id} className="uiverse-search-label">
        Search
      </label>
      <input
        id={id}
        required
        pattern=".*\S.*"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="uiverse-search-input"
      />
      <span className="uiverse-search-caret" />
    </div>
  )
}
