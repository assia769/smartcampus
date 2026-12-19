import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { getAuth } from '../lib/auth'
import { formatDate, getAgendaSalle, heure, lundiDe, type AgendaSalle, type ItemSalle } from '../api/planning'
import { expliquer } from '../api/erreurs'
import PopupMessage, { type PopupProps } from './PopupMessage'

const OUVERTURE = 8 * 60 // 08:00
const FERMETURE = 20 * 60 // 20:00
const PX_HEURE = 34
const HAUTEUR = ((FERMETURE - OUVERTURE) / 60) * PX_HEURE
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

const minutes = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16))
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const haut = (m: number) => ((Math.min(Math.max(m, OUVERTURE), FERMETURE) - OUVERTURE) / 60) * PX_HEURE

/** Seules les réservations CONFIRMEE bloquent la salle (une demande en attente ne bloque pas). */
function creneauxLibres(jour: Date, items: ItemSalle[], maintenant: Date): [number, number][] {
  const auj = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate())
  if (jour < auj) return []
  let curseur = OUVERTURE
  if (formatDate(jour) === formatDate(maintenant)) {
    const m = maintenant.getHours() * 60 + maintenant.getMinutes()
    curseur = Math.max(OUVERTURE, Math.ceil(m / 30) * 30)
  }
  const occupes = items
    .filter((r) => r.statut === 'CONFIRMEE' && r.dateDebut.slice(0, 10) === formatDate(jour))
    .map((r) => [minutes(r.dateDebut), minutes(r.dateFin)] as const)
    .sort((a, b) => a[0] - b[0])
  const libres: [number, number][] = []
  for (const [s, e] of occupes) {
    if (s > curseur) libres.push([curseur, Math.min(s, FERMETURE)])
    curseur = Math.max(curseur, e)
  }
  if (curseur < FERMETURE) libres.push([curseur, FERMETURE])
  return libres.filter(([a, b]) => b - a >= 30)
}

function statutMaintenant(items: ItemSalle[], now: Date): string {
  const m = now.getHours() * 60 + now.getMinutes()
  if (m < OUVERTURE || m >= FERMETURE) return 'En dehors des heures de réservation (08:00 à 20:00).'
  const jour = items
    .filter((r) => r.statut === 'CONFIRMEE' && r.dateDebut.slice(0, 10) === formatDate(now))
    .map((r) => [minutes(r.dateDebut), minutes(r.dateFin)] as const)
    .sort((a, b) => a[0] - b[0])
  const enCours = jour.find(([s, e]) => s <= m && m < e)
  if (enCours) {
    let fin = enCours[1]
    for (const [s, e] of jour) if (s <= fin && e > fin) fin = e
    return fin >= FERMETURE ? "Occupée jusqu'à la fermeture (20:00)." : `Occupée maintenant, libre à partir de ${hhmm(fin)}.`
  }
  const prochain = jour.find(([s]) => s > m)
  return prochain ? `Libre maintenant jusqu'à ${hhmm(prochain[0])}.` : 'Libre maintenant, pour le reste de la journée.'
}

export default function HistoriqueSalleModal({ salleId, onClose }: { salleId: number; onClose: () => void }) {
  const role = getAuth()?.role
  const peutReserver = role === 'ETUDIANT' || role === 'ENSEIGNANT' || role === 'ADMIN'
  const [lundi, setLundi] = useState(() => lundiDe(new Date()))
  const [data, setData] = useState<AgendaSalle | null>(null)
  const [popup, setPopup] = useState<PopupProps | null>(null)
  const maintenant = new Date()

  useEffect(() => {
    let annule = false
    setData(null)
    getAgendaSalle(salleId, lundi)
      .then((d) => { if (!annule) setData(d) })
      .catch((e: unknown) => { if (!annule) setPopup({ type: 'erreur', ...expliquer(e), onClose: () => setPopup(null) }) })
    return () => { annule = true }
  }, [salleId, lundi])

  useEffect(() => {
    const fermer = (e: KeyboardEvent) => e.key === 'Escape' && !popup && onClose()
    window.addEventListener('keydown', fermer)
    return () => window.removeEventListener('keydown', fermer)
  }, [onClose, popup])

  const jours = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + i)),
    [lundi],
  )
  const decaler = (n: number) => setLundi((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n))
  const semaineCourante = formatDate(lundi) === formatDate(lundiDe(maintenant))
  const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  const auj = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate())
  const items = data?.reservations ?? []
  const nbHeures = (FERMETURE - OUVERTURE) / 60

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bordeaux-900/50 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-bordeaux-900">{data ? data.salleNom : 'Agenda de la salle'}</h2>
            <div className="mt-2 h-0.5 w-12 bg-gold" />
            {data && <p className="mt-2 text-sm text-slate-600">Bâtiment {data.batiment}</p>}
          </div>
          <div className="flex items-center gap-2">
            {peutReserver && data && data.etat !== 'HORS_SERVICE' && (
              <Link to={`/reserver?salle=${salleId}`} onClick={onClose}
                className="rounded-xl bg-bordeaux-600 px-4 py-2 text-sm font-semibold text-white hover:bg-bordeaux-700">
                Réserver cette salle
              </Link>
            )}
            <button onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-500 hover:bg-ivory"><X size={18} /></button>
          </div>
        </div>

        {data?.etat === 'HORS_SERVICE' && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Cette salle est hors service : elle n'est pas réservable.
          </p>
        )}
        {data && data.etat !== 'HORS_SERVICE' && semaineCourante && (
          <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {statutMaintenant(items, maintenant)}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button onClick={() => decaler(-7)} aria-label="Semaine précédente" className="rounded-lg border border-slate-200 p-2 hover:border-gold"><ChevronLeft size={16} /></button>
          <span className="min-w-48 text-center font-display text-sm font-bold text-bordeaux-900">Semaine du {fmt(jours[0])} au {fmt(jours[6])}</span>
          <button onClick={() => decaler(7)} aria-label="Semaine suivante" className="rounded-lg border border-slate-200 p-2 hover:border-gold"><ChevronRight size={16} /></button>
          {!semaineCourante && (
            <button onClick={() => setLundi(lundiDe(new Date()))} className="rounded-lg px-3 py-1.5 text-sm font-medium text-bordeaux-600 hover:bg-ivory">Cette semaine</button>
          )}
        </div>

        <div className="mt-3 overflow-x-auto">
          <div className="grid min-w-[680px] grid-cols-[44px_repeat(7,minmax(0,1fr))] text-xs">
            <div />
            {jours.map((j, i) => (
              <div key={i} className={`border-b border-slate-200 p-1 text-center font-semibold ${formatDate(j) === formatDate(maintenant) ? 'text-bordeaux-600' : 'text-slate-600'}`}>
                {JOURS[i]} {j.getDate()}
              </div>
            ))}

            <div className="relative" style={{ height: HAUTEUR }}>
              {Array.from({ length: nbHeures }, (_, k) => (
                <span key={k} className="absolute right-1 -translate-y-1/2 text-[10px] text-slate-400" style={{ top: k * PX_HEURE }}>
                  {hhmm(OUVERTURE + k * 60)}
                </span>
              ))}
            </div>

            {jours.map((j, i) => {
              const duJour = items.filter((r) => r.dateDebut.slice(0, 10) === formatDate(j))
              const passe = j < auj ? HAUTEUR : formatDate(j) === formatDate(maintenant)
                ? haut(maintenant.getHours() * 60 + maintenant.getMinutes()) : 0
              return (
                <div key={i} className="relative border-l border-slate-200 bg-emerald-50/60" style={{ height: HAUTEUR }}>
                  {Array.from({ length: nbHeures }, (_, k) => (
                    <div key={k} className="absolute inset-x-0 border-t border-slate-200/70" style={{ top: k * PX_HEURE }} />
                  ))}
                  {passe > 0 && <div className="absolute inset-x-0 top-0 bg-slate-300/50" style={{ height: passe }} />}
                  {duJour.map((r) => {
                    const top = haut(minutes(r.dateDebut))
                    const h = Math.max(haut(minutes(r.dateFin)) - top, 14)
                    const attente = r.statut === 'EN_ATTENTE'
                    const couleur = attente
                      ? 'border border-dashed border-amber-400 bg-amber-100 text-amber-900'
                      : r.mienne ? 'bg-gold text-bordeaux-900' : 'bg-bordeaux-600 text-white'
                    const libelle = r.mienne ? 'Vous' : r.demandeur ?? 'Occupée'
                    return (
                      <div key={r.id} className={`absolute inset-x-0.5 overflow-hidden rounded-md px-1 py-0.5 text-[10px] leading-tight ${couleur}`}
                        style={{ top, height: h }}
                        title={`${heure(r.dateDebut)} à ${heure(r.dateFin)} · ${attente ? 'Demande en attente de validation' : libelle}${r.motif ? ` · ${r.motif}` : ''}`}>
                        <b>{heure(r.dateDebut)}–{heure(r.dateFin)}</b><br />{attente ? 'En attente' : libelle}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
          <li><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-emerald-100 ring-1 ring-emerald-300" />Libre</li>
          <li><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-bordeaux-600" />Occupée</li>
          <li><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-gold" />Votre réservation</li>
          <li><span className="mr-1.5 inline-block h-3 w-3 rounded-sm border border-dashed border-amber-400 bg-amber-100" />Demande en attente (ne bloque pas le créneau)</li>
        </ul>

        {data && data.etat !== 'HORS_SERVICE' && (
          <section className="mt-6">
            <h3 className="font-display text-lg font-bold text-bordeaux-900">Créneaux libres cette semaine</h3>
            {peutReserver && <p className="text-xs text-slate-500">Cliquez sur un créneau pour réserver à partir de cette heure.</p>}
            <ul className="mt-3 space-y-2">
              {jours.map((j, i) => {
                if (j < auj) return null
                const libres = creneauxLibres(j, items, maintenant)
                return (
                  <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-28 shrink-0 capitalize text-slate-600">{j.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}</span>
                    {libres.length === 0
                      ? <span className="text-slate-400">Complet</span>
                      : libres.map(([a, b]) => {
                        const cls = 'rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800'
                        return peutReserver ? (
                          <Link key={a} onClick={onClose} className={cls + ' hover:border-gold hover:bg-white'}
                            to={`/reserver?salle=${salleId}&date=${formatDate(j)}&heure=${hhmm(a)}`}>
                            {hhmm(a)} à {hhmm(b)}
                          </Link>
                        ) : <span key={a} className={cls}>{hhmm(a)} à {hhmm(b)}</span>
                      })}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {!data && !popup && <p className="mt-6 text-center text-sm text-slate-500">Chargement…</p>}
      </div>

      {popup && <PopupMessage {...popup} />}
    </div>
  )
}