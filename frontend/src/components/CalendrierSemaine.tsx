import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getCalendrierSemaine, getSalles, heure, lundiDe, type CreneauSalle } from '../api/planning'
import { expliquer } from '../api/erreurs'
import HistoriqueSalleModal from './HistoriqueSalleModal'
import PopupMessage, { type PopupProps } from './PopupMessage'
import { inputCls } from './ui'

const HEURES = Array.from({ length: 12 }, (_, i) => 8 + i) // 08:00 à 19:00
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

export default function CalendrierSemaine({ rafraichir = 0 }: { rafraichir?: number }) {
  const [lundi, setLundi] = useState(() => lundiDe(new Date()))
  const [creneaux, setCreneaux] = useState<CreneauSalle[]>([])
  const [batiment, setBatiment] = useState('')
  const [chargement, setChargement] = useState(true)
  const [popup, setPopup] = useState<PopupProps | null>(null)
  const [salleOuverte, setSalleOuverte] = useState<number | null>(null)
  const [horsService, setHorsService] = useState<{ id: number; nom: string; batiment: string }[]>([])

  useEffect(() => {
    getSalles()
      .then((s) => setHorsService(s.filter((x) => x.etat === 'HORS_SERVICE')))
      .catch(() => setHorsService([]))
  }, [rafraichir])

  useEffect(() => {
    let annule = false
    setChargement(true)
    getCalendrierSemaine(lundi)
      .then((d) => { if (!annule) setCreneaux(d) })
      .catch((e: unknown) => { if (!annule) setPopup({ type: 'erreur', ...expliquer(e), onClose: () => setPopup(null) }) })
      .finally(() => { if (!annule) setChargement(false) })
    return () => { annule = true }
  }, [lundi, rafraichir])

  const batiments = useMemo(() => [...new Set(creneaux.map((c) => c.batiment))].sort(), [creneaux])
  const visibles = useMemo(() => creneaux.filter((c) => !batiment || c.batiment === batiment), [creneaux, batiment])

  const decaler = (jours: number) =>
    setLundi((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + jours))

  const dimanche = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + 6)
  const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

  /** Réservations qui occupent l'heure h du jour j (0 = lundi). */
  const dansCase = (j: number, h: number) => {
    const debutCase = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + j, h)
    const finCase = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + j, h + 1)
    return visibles.filter((c) => new Date(c.dateDebut) < finCase && new Date(c.dateFin) > debutCase)
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => decaler(-7)} aria-label="Semaine précédente" className="rounded-lg border border-slate-200 p-2 hover:border-gold"><ChevronLeft size={16} /></button>
          <h2 className="min-w-52 text-center font-display text-base font-bold text-bordeaux-900">
            Semaine du {fmt(lundi)} au {fmt(dimanche)}
          </h2>
          <button onClick={() => decaler(7)} aria-label="Semaine suivante" className="rounded-lg border border-slate-200 p-2 hover:border-gold"><ChevronRight size={16} /></button>
          <button onClick={() => setLundi(lundiDe(new Date()))} className="rounded-lg px-3 py-1.5 text-sm font-medium text-bordeaux-600 hover:bg-ivory">
            Cette semaine
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Bâtiment
          <select value={batiment} onChange={(e) => setBatiment(e.target.value)} className={inputCls + ' !w-auto'}>
            <option value="">Tous</option>
            {batiments.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
      </div>

      {horsService.some((s) => !batiment || s.batiment === batiment) && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          <b>Hors service, non réservables :</b>{' '}
          {horsService.filter((s) => !batiment || s.batiment === batiment).map((s) => s.nom).join(', ')}
        </p>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] table-fixed border-collapse text-xs">
          <thead>
            <tr>
              <th className="w-14 p-1" />
              {JOURS.map((j, i) => {
                const d = new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + i)
                const aujourdhui = d.toDateString() === new Date().toDateString()
                return (
                  <th key={j} className={`border-b border-slate-200 p-1.5 font-semibold ${aujourdhui ? 'text-bordeaux-600' : 'text-slate-600'}`}>
                    {j} {d.getDate()}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {HEURES.map((h) => (
              <tr key={h}>
                <td className="border-b border-slate-100 p-1 text-right align-top text-slate-400">{String(h).padStart(2, '0')}:00</td>
                {JOURS.map((_, j) => (
                  <td key={j} className="h-12 border-b border-l border-slate-100 p-0.5 align-top">
                    <div className="flex flex-wrap gap-0.5">
                      {dansCase(j, h).map((c) => (
                        <button
                          key={`${c.salleId}-${c.dateDebut}`}
                          onClick={() => setSalleOuverte(c.salleId)}
                          title={`${c.salleNom} · ${heure(c.dateDebut)} à ${heure(c.dateFin)}${c.demandeur ? ` · ${c.demandeur}` : ''}`}
                          className={`truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight ${
                            c.mienne ? 'bg-gold text-bordeaux-900' : 'bg-bordeaux-600/10 text-bordeaux-900 hover:bg-bordeaux-600/20'
                          }`}
                        >
                          {c.salleNom}
                        </button>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!chargement && visibles.length === 0 && (
        <p className="mt-3 text-center text-sm text-slate-500">Aucune réservation cette semaine : toutes les salles sont libres.</p>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Chaque pastille est une salle occupée sur l'heure. Vos réservations sont en or. Cliquez sur une salle pour voir son agenda et savoir quand elle est libre.
      </p>

      {salleOuverte !== null && <HistoriqueSalleModal salleId={salleOuverte} onClose={() => setSalleOuverte(null)} />}
      {popup && <PopupMessage {...popup} />}
    </div>
  )
}