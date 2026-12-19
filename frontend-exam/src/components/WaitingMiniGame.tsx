import { useState, useEffect } from 'react'

const SYMBOLS = ['🎯', '📚', '💡', '🚀', '🎨', '🍀']

function createDeck() {
  return [...SYMBOLS, ...SYMBOLS]
    .sort(() => Math.random() - 0.5)
    .map((symbol, idx) => ({ id: idx, symbol, matched: false }))
}

export default function WaitingMiniGame() {
  const [open, setOpen] = useState(false)
  const [cards, setCards] = useState(createDeck)
  const [flipped, setFlipped] = useState<number[]>([])
  const [moves, setMoves] = useState(0)

  useEffect(() => {
    if (flipped.length !== 2) return
    const [a, b] = flipped
    if (cards[a].symbol === cards[b].symbol) {
      setCards((prev) => prev.map((c, idx) => (idx === a || idx === b ? { ...c, matched: true } : c)))
      setFlipped([])
    } else {
      const t = setTimeout(() => setFlipped([]), 650)
      return () => clearTimeout(t)
    }
  }, [flipped, cards])

  const handleFlip = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || cards[idx].matched) return
    setFlipped((prev) => [...prev, idx])
    if (flipped.length === 1) setMoves((m) => m + 1)
  }

  const reset = () => {
    setCards(createDeck())
    setFlipped([])
    setMoves(0)
  }

  const allMatched = cards.every((c) => c.matched)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold border border-indigo-200 transition-colors"
      >
        🎮 Chơi mini-game thư giãn trong lúc chờ
      </button>
    )
  }

  return (
    <div className="mt-5 pt-5 border-t border-slate-100 text-left">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="text-xs font-bold text-slate-800">🎮 Lật thẻ thư giãn</div>
          <div className="text-[11px] text-slate-500">Số lượt: {moves} {allMatched ? '· 🎉 Hoàn thành!' : ''}</div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={reset} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium">
            Chơi lại
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-xs px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100">
            Thu gọn
          </button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {cards.map((card, idx) => {
          const isOpen = card.matched || flipped.includes(idx)
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleFlip(idx)}
              className={`h-12 rounded-xl text-lg font-bold transition-all border ${
                card.matched
                  ? 'bg-emerald-50 border-emerald-200'
                  : isOpen
                    ? 'bg-indigo-50 border-indigo-300'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-400'
              }`}
            >
              {isOpen ? card.symbol : '?'}
            </button>
          )
        })}
      </div>
    </div>
  )
}
