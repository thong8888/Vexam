/*
 * From Uiverse.io by Yaya12085 - https://uiverse.io/Yaya12085/grumpy-fox-39
 * MIT License, Copyright (c) Yaya12085 (Yaya Mohamed)
 */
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
        <div className="bg-white rounded-xl max-w-[340px] w-full shadow-2xl overflow-hidden">
          <div className="px-5 pt-6 pb-4 text-center">
            <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
              dialog.kind === 'confirm' ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'
            }`}>
              <svg aria-hidden="true" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" fill="none" className="w-6 h-6">
                <path
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <h3 className="mt-3 text-base font-semibold text-gray-900">
              {dialog.kind === 'alert' ? 'Thông báo' : dialog.kind === 'confirm' ? 'Xác nhận thao tác' : 'Nhập thông tin'}
            </h3>
            <p className="mt-2 text-sm text-gray-500 whitespace-pre-line">{dialog.message}</p>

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
                className="mt-4 w-full text-sm"
              />
            )}
          </div>

          <div className="bg-gray-50 px-5 py-3.5 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                if (dialog.kind === 'alert') dialog.resolve()
                else if (dialog.kind === 'confirm') dialog.resolve(true)
                else dialog.resolve(inputVal)
                close()
              }}
              className={`inline-flex w-full justify-center rounded-lg px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors cursor-pointer ${
                dialog.kind === 'confirm' ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              Xác nhận
            </button>
            {dialog.kind !== 'alert' && (
              <button
                type="button"
                onClick={() => {
                  if (dialog.kind === 'confirm') dialog.resolve(false)
                  else dialog.resolve(null)
                  close()
                }}
                className="inline-flex w-full justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
