/*
 * From Uiverse.io by Nawsome - https://uiverse.io/Nawsome/wet-mayfly-23
 * MIT License, Copyright (c) Nawsome
 */
interface HamsterLoaderProps {
  size?: 'sm' | 'md' | 'lg'
  label?: string
}

export default function HamsterLoader({ size = 'md', label }: HamsterLoaderProps) {
  const fontSize = size === 'sm' ? '7px' : size === 'lg' ? '14px' : '10px'
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div
        aria-label="Orange and tan hamster running in a metal wheel"
        role="img"
        className="uiverse-wheel-and-hamster"
        style={{ fontSize }}
      >
        <div className="uiverse-wheel" />
        <div className="uiverse-hamster">
          <div className="uiverse-hamster__body">
            <div className="uiverse-hamster__head">
              <div className="uiverse-hamster__ear" />
              <div className="uiverse-hamster__eye" />
              <div className="uiverse-hamster__nose" />
            </div>
            <div className="uiverse-hamster__limb uiverse-hamster__limb--fr" />
            <div className="uiverse-hamster__limb uiverse-hamster__limb--fl" />
            <div className="uiverse-hamster__limb uiverse-hamster__limb--br" />
            <div className="uiverse-hamster__limb uiverse-hamster__limb--bl" />
            <div className="uiverse-hamster__tail" />
          </div>
        </div>
        <div className="uiverse-spoke" />
      </div>
      {label && <span className="text-xs font-medium text-slate-500">{label}</span>}
    </div>
  )
}
