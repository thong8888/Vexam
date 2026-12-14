import { useEffect, useState } from 'react'

type DialogState =
  | { kind: 'alert'; message: string; resolve: () => void }
  | { kind: 'confirm'; message: string; resolve: (ok: boolean) => void }
  | { kind: 'prompt'; message: string; placeholder?: string; resolve: (val: string | null) => void }

let openDialogFn: ((d: DialogState) => void) | null = null

export function uiAlert(message: string): Promise<void> {
  return new Promise((resolve) => {
    if (openDialogFn) openDialogFn({ kind: 'alert', message, resolve })
    else { window.alert(message); resolve() }
  })
}

export function uiConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (openDialogFn) openDialogFn({ kind: 'confirm', message, resolve })
    else resolve(window.confirm(message))
  })
}

export function uiPrompt(message: string, placeholder = ''): Promise<string | null> {
  return new Promise((resolve) => {
    if (openDialogFn) openDialogFn({ kind: 'prompt', message, placeholder, resolve })
    else resolve(window.prompt(message))
  })
}

export default function UiDialogHost() {
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [inputVal, setInputVal] = useState('')

  useEffect(() => {
    openDialogFn = (d) => {
      setInputVal('')
      setDialog(d)
    }
    return () => { openDialogFn = null }
  }, [])

  if (!dialog) return null

  const close = () => setDialog(null)

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6">
        <h3 className="text-base font-bold text-slate-900 mb-2">
          {dialog.kind === 'alert' ? 'Thông báo' : dialog.kind === 'confirm' ? 'Xác nhận thao tác' : 'Nhập thông tin'}
        </h3>
        <p className="text-sm text-slate-600 mb-4 whitespace-pre-line">{dialog.message}</p>

        {dialog.kind === 'prompt' && (
          <input
            autoFocus
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder={dialog.placeholder || 'Nhập nội dung...'}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                dialog.resolve(inputVal)
                close()
              }
            }}
            className="w-full border border-slate-200 bg-slate-50 rounded-xl px-3.5 py-2.5 text-sm mb-4 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        )}

        <div className="flex justify-end gap-2.5">
          {dialog.kind !== 'alert' && (
            <button
              type="button"
              onClick={() => {
                if (dialog.kind === 'confirm') dialog.resolve(false)
                else dialog.resolve(null)
                close()
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              Hủy
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (dialog.kind === 'alert') dialog.resolve()
              else if (dialog.kind === 'confirm') dialog.resolve(true)
              else dialog.resolve(inputVal)
              close()
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm"
          >
            Xác nhận
          </button>
        </div>
      </div>
    </div>
  )
}
