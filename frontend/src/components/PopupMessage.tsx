import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { btnGhost, btnPrimary } from './ui'

export type PopupProps = {
  type?: 'erreur' | 'info' | 'succes'
  titre: string
  message: string
  conseil?: string
  action?: { label: string; to: string }
  onClose: () => void
}

const STYLES = {
  erreur: { rond: 'bg-red-100 text-red-700', signe: '!' },
  info: { rond: 'bg-amber-100 text-amber-700', signe: 'i' },
  succes: { rond: 'bg-emerald-100 text-emerald-700', signe: '✓' },
} as const

export default function PopupMessage({ type = 'erreur', titre, message, conseil, action, onClose }: PopupProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const s = STYLES[type]

  useEffect(() => {
    ref.current?.focus()
    const fermer = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', fermer)
    return () => window.removeEventListener('keydown', fermer)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-bordeaux-900/50 p-4" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="popup-titre"
        aria-describedby="popup-message"
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-bold ${s.rond}`}
          aria-hidden="true"
        >
          {s.signe}
        </div>
        <h2 id="popup-titre" className="mt-4 font-display text-xl font-bold text-bordeaux-900">{titre}</h2>
        <div className="mx-auto mt-2 h-0.5 w-10 bg-gold" />
        <p id="popup-message" className="mt-3 text-sm text-slate-600">{message}</p>
        {conseil && <p className="mt-3 rounded-xl bg-ivory px-4 py-3 text-sm text-slate-700">{conseil}</p>}

        <div className="mt-6 flex flex-col gap-2">
          {action && (
            <button
              onClick={() => { onClose(); navigate(action.to) }}
              className={btnPrimary + ' w-full'}
            >
              {action.label}
            </button>
          )}
          <button ref={ref} onClick={onClose} className={(action ? btnGhost : btnPrimary) + ' w-full'}>
            {action ? 'Fermer' : 'Compris'}
          </button>
        </div>
      </div>
    </div>
  )
}