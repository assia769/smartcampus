import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { notificationsApi, type Echec } from '../lib/notifications'
import { fmt } from '../lib/reservations'

export default function EchecsNotifications() {
  const [echecs, setEchecs] = useState<Echec[]>([])
  const [occupe, setOccupe] = useState<number | null>(null)

  const charger = useCallback(() => {
    notificationsApi.echecs().then(setEchecs).catch(() => setEchecs([]))
  }, [])

  useEffect(() => {
    charger()
    const t = setInterval(charger, 60000)
    return () => clearInterval(t)
  }, [charger])

  async function renvoyer(id: number) {
    setOccupe(id)
    try {
      await notificationsApi.renvoyer(id)
    } finally {
      setOccupe(null)
      charger()
    }
  }

  if (echecs.length === 0) return null

  return (
    <section className="rounded-2xl border border-red-200 bg-red-50/60 p-6 shadow-sm">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-red-800">
        <AlertTriangle size={18} /> Notifications en échec ({echecs.length})
      </h2>
      <p className="mt-1 text-xs text-red-700">
        Ces e-mails n'ont pas pu être envoyés. Les nouvelles tentatives automatiques s'arrêtent après 3 essais.
      </p>
      <ul className="mt-4 divide-y divide-red-100">
        {echecs.slice(0, 5).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-800">{e.sujet} · {e.destinataire}</p>
              <p className="truncate text-xs text-slate-600">{e.derniereErreur ?? 'Erreur inconnue'}</p>
              <p className="text-[11px] text-slate-500">
                {e.tentatives} tentative(s){e.dateDernierEssai ? ` · dernier essai ${fmt(e.dateDernierEssai)}` : ''}
                {e.definitif ? ' · abandonné' : ' · nouvel essai automatique'}
              </p>
            </div>
            <button
              onClick={() => renvoyer(e.id)}
              disabled={occupe === e.id}
              className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              <RefreshCw size={14} /> Renvoyer
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}