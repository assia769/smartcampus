import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Building2, CheckCircle2, Clock, XCircle } from 'lucide-react'
import { notificationsApi, type Notif } from '../lib/notifications'
import { fmt } from '../lib/reservations'

const STYLES: Record<Notif['type'], { icone: ReactNode; cls: string; cible: string }> = {
  CONFIRMATION: { icone: <CheckCircle2 size={16} />, cls: 'bg-emerald-100 text-emerald-700', cible: '/reservations' },
  ANNULATION: { icone: <XCircle size={16} />, cls: 'bg-red-100 text-red-700', cible: '/reservations' },
  RAPPEL: { icone: <Clock size={16} />, cls: 'bg-amber-100 text-amber-700', cible: '/reservations' },
  DEMANDE_AMPHI: { icone: <Building2 size={16} />, cls: 'bg-bordeaux-600/10 text-bordeaux-600', cible: '/demandes' },
}

export default function NotificationBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notif[]>([])
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLDivElement>(null)

  const compter = useCallback(async () => {
    try {
      setCount((await notificationsApi.nonLues()).count)
    } catch {
      /* ignoré : le compteur réessaiera */
    }
  }, [])

  const charger = useCallback(async () => {
    try {
      setItems(await notificationsApi.lister())
    } catch {
      /* ignoré */
    }
  }, [])

  // Compteur rafraîchi toutes les 30 s
  useEffect(() => {
    compter()
    const t = setInterval(compter, 30000)
    return () => clearInterval(t)
  }, [compter])

  // Liste chargée à l'ouverture ; fermeture au clic extérieur
  useEffect(() => {
    if (!open) return
    charger()
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open, charger])

  async function ouvrir(n: Notif) {
    if (!n.lue) {
      try {
        await notificationsApi.marquerLue(n.id)
        setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, lue: true } : i)))
        setCount((c) => Math.max(0, c - 1))
      } catch {
        /* ignoré */
      }
    }
    setOpen(false)
    navigate((STYLES[n.type] ?? STYLES.CONFIRMATION).cible)
  }

  async function toutLu() {
    try {
      await notificationsApi.toutMarquerLu()
      setItems((prev) => prev.map((i) => ({ ...i, lue: true })))
      setCount(0)
    } catch {
      /* ignoré */
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-gold hover:text-bordeaux-600"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-bordeaux-600 px-1 text-[11px] font-semibold text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-96 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-display text-base font-bold text-bordeaux-900">Notifications</p>
            <button onClick={toutLu} disabled={count === 0}
              className="text-xs font-medium text-bordeaux-600 hover:underline disabled:text-slate-400 disabled:no-underline">
              Tout marquer comme lu
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && (
              <li className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-slate-500">
                <Bell size={22} className="text-slate-300" />
                Aucune notification pour le moment.
              </li>
            )}
            {items.map((n) => {
              const st = STYLES[n.type] ?? STYLES.CONFIRMATION
              return (
                <li key={n.id}>
                  <button onClick={() => ouvrir(n)}
                    className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left transition hover:bg-ivory/70 ${n.lue ? '' : 'bg-amber-50/50'}`}>
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${st.cls}`}>{st.icone}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm text-slate-800 ${n.lue ? 'font-medium' : 'font-bold'}`}>{n.sujet}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{n.message}</span>
                      <span className="mt-1 block text-[11px] text-slate-400">{fmt(n.dateCreation)}</span>
                    </span>
                    {!n.lue && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-bordeaux-600" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}