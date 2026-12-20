import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2, CalendarDays, Clock, Hourglass, ShieldCheck, Users } from 'lucide-react'
import Navbar from '../components/Navbar'
import ConfirmerReservation from '../components/ConfirmerReservation'
import { getAuth } from '../lib/auth'
import type { Salle } from '../lib/salles'
import { reservationsApi, jourISO, fmt } from '../lib/reservations'
import { Label, inputCls, btnPrimary, btnGhost } from '../components/ui'
import PopupMessage, { type PopupProps } from '../components/PopupMessage'
import HistoriqueSalleModal from '../components/HistoriqueSalleModal'
import { getAlternatives, versIso } from '../api/planning'
import { controleCreneau, expliquer } from '../api/erreurs'

const DUREES = [30, 60, 90, 120, 180, 240]
const libelleDuree = (m: number) =>
  m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`

type Popup = Omit<PopupProps, 'onClose'>

function Champ({ icone, titre, children }: { icone: ReactNode; titre: string; children: ReactNode }) {
  return (
    <div>
      <Label>
        <span className="flex items-center gap-1.5"><span className="text-gold">{icone}</span>{titre}</span>
      </Label>
      {children}
    </div>
  )
}

export default function ReserverPage() {
  const role = getAuth()?.role
  const [params] = useSearchParams()
  const salleCible = Number(params.get('salle')) || null

  const [date, setDate] = useState(params.get('date') ?? jourISO(1))
  const [heure, setHeure] = useState(params.get('heure') ?? '08:00')
  const [duree, setDuree] = useState(60)
  const [type, setType] = useState('')
  const [capaciteMin, setCapaciteMin] = useState('')
  const [equipements, setEquipements] = useState<string[]>([])

  const [libres, setLibres] = useState<Salle[]>([])
  const [suggestions, setSuggestions] = useState<Salle[]>([])
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [choix, setChoix] = useState<Salle | null>(null)
  const [agendaId, setAgendaId] = useState<number | null>(null)

  const debut = `${date}T${heure}`

  // Arrivée depuis l'agenda d'une salle : on reprend la date et l'heure du créneau cliqué
  useEffect(() => {
    const d = params.get('date')
    const h = params.get('heure')
    if (d) setDate(d)
    if (h) setHeure(h)
  }, [params])

  async function charger() {
    const probleme = controleCreneau(date, heure, duree)
    if (probleme) {
      setLibres([])
      setSuggestions([])
      setLoading(false)
      setPopup({ type: 'erreur', ...probleme })
      return
    }
    setLoading(true)
    try {
      const l = await reservationsApi.disponibles({ debut, dureeMinutes: duree, type, capaciteMin })
      setLibres(l)
      if (salleCible && !l.some((s) => s.id === salleCible)) {
        // Salle choisie occupée : alternatives libres sur tout le créneau, même capacité et mêmes équipements
        const r = await getAlternatives({
          salleId: salleCible,
          debut: versIso(date, heure),
          dureeMinutes: duree,
          capaciteMin: capaciteMin ? Number(capaciteMin) : undefined,
          equipements,
        })
        setSuggestions(r.alternatives.map((a) => a.salle) as unknown as Salle[])
      } else {
        setSuggestions([])
      }
      setEchec(false)
    } catch (e) {
      setLibres([])
      setSuggestions([])
      setEchec(true)
      setPopup({ type: 'erreur', ...expliquer(e) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const t = setTimeout(charger, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, heure, duree, type, capaciteMin, equipements, salleCible])

  function fini(demande: boolean) {
    const s = choix
    setChoix(null)
    setPopup({
      type: demande ? 'info' : 'succes',
      titre: demande ? 'Demande envoyée à l’administration' : 'Réservation confirmée',
      message: `${s?.nom} · bâtiment ${s?.batiment} — ${fmt(debut)} · ${duree} min.${
        demande ? ' Cet espace nécessite la validation d’un administrateur.' : ''}`,
      conseil: demande
        ? 'Vous verrez la décision (et le motif en cas de refus) dans « Mes réservations ».'
        : 'Annulation gratuite jusqu’à 1 heure avant le début.',
      action: { label: 'Voir mes réservations', to: '/reservations' },
    })
    charger()
  }

  function erreurReservation(e: unknown) {
    setPopup({ type: 'erreur', ...expliquer(e) })
    if (/déjà réservé|hors service/i.test((e as Error).message ?? '')) {
      setChoix(null)
      charger()
    }
  }

  // Équipements proposés : ceux des salles libres, plus ceux déjà cochés
  const nomsEquipements = useMemo(
    () => [...new Set([...libres.flatMap((s) => s.equipements.map((e) => e.nom)), ...equipements])]
      .sort((a, b) => a.localeCompare(b)),
    [libres, equipements],
  )
  const basculer = (nom: string) =>
    setEquipements((l) => (l.includes(nom) ? l.filter((x) => x !== nom) : [...l, nom]))
  const aLesEquipements = (s: Salle) =>
    equipements.every((n) =>
      s.equipements.some((e) => e.nom.toLowerCase() === n.toLowerCase()
        && (e as { etat?: string }).etat !== 'DEFECTUEUX'))

  const cible = salleCible ? libres.find((s) => s.id === salleCible) : undefined
  const cibleOccupee = salleCible !== null && !cible && !loading && !echec
  const liste = cible ? [cible] : cibleOccupee ? suggestions : libres.filter(aLesEquipements)

  // Résumé lisible du créneau choisi
  const dDebut = new Date(`${date}T${heure}`)
  const dFin = new Date(dDebut.getTime() + duree * 60000)
  const hh = (x: Date) => x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const resume = Number.isNaN(dDebut.getTime()) ? ''
    : `${dDebut.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${hh(dDebut)} → ${hh(dFin)}`

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">Réservation</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-bordeaux-900">Réserver une salle</h1>
          <div className="mt-2 h-0.5 w-16 bg-gold" />
          <p className="mt-3 max-w-2xl text-sm text-slate-600">
            Choisissez un créneau : seules les salles libres sont affichées. Les amphithéâtres sont soumis à la
            validation de l'administration.
          </p>

          {/* Filtres */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Champ icone={<CalendarDays size={14} />} titre="Date">
                <input type="date" min={jourISO(0)} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
              </Champ>
              <Champ icone={<Clock size={14} />} titre="Heure de début">
                <input type="time" step={900} min="08:00" max="19:30" value={heure}
                  onChange={(e) => setHeure(e.target.value)} className={inputCls} />
              </Champ>
              <Champ icone={<Hourglass size={14} />} titre="Durée">
                <select value={duree} onChange={(e) => setDuree(Number(e.target.value))} className={inputCls}>
                  {DUREES.map((d) => <option key={d} value={d}>{libelleDuree(d)}</option>)}
                </select>
              </Champ>
              <Champ icone={<Building2 size={14} />} titre="Type">
                <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
                  <option value="">Tous</option>
                  <option value="SALLE">Salle</option>
                  <option value="AMPHITHEATRE">Amphithéâtre</option>
                </select>
              </Champ>
              <Champ icone={<Users size={14} />} titre="Capacité min.">
                <input type="number" min={1} value={capaciteMin} onChange={(e) => setCapaciteMin(e.target.value)}
                  placeholder="Ex. 30" className={inputCls} />
              </Champ>
            </div>

            {nomsEquipements.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <Label>Équipements nécessaires</Label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {nomsEquipements.map((nom) => {
                    const actif = equipements.includes(nom)
                    return (
                      <button key={nom} type="button" onClick={() => basculer(nom)} aria-pressed={actif}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                          actif ? 'border-bordeaux-600 bg-bordeaux-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-gold'}`}>
                        {nom}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {resume && (
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays size={15} className="text-gold" />
              Créneau recherché : <b className="capitalize text-bordeaux-900">{resume}</b>
            </p>
          )}

          {cibleOccupee && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
              <span>
                <b>La salle choisie n'est pas disponible à ce créneau.</b>{' '}
                {suggestions.length > 0
                  ? 'Voici des salles libres sur tout le créneau, avec au moins la même capacité :'
                  : 'Aucune salle équivalente n’est libre : essayez une autre heure ou retirez un équipement.'}
              </span>
              <div className="flex gap-4">
                <button onClick={() => setAgendaId(salleCible)} className="font-semibold underline">Voir son agenda</button>
                <a href="#/reserver" className="font-semibold underline">Voir toutes les salles libres</a>
              </div>
            </div>
          )}

          {/* En-tête des résultats */}
          {!loading && !echec && liste.length > 0 && (
            <h2 className="mt-8 font-display text-xl font-bold text-bordeaux-900">
              {cibleOccupee ? 'Salles alternatives' : 'Salles disponibles'}
              <span className="ml-2 rounded-full bg-bordeaux-600/10 px-2.5 py-0.5 align-middle font-sans text-xs font-semibold text-bordeaux-600">
                {liste.length}
              </span>
            </h2>
          )}

          {/* Chargement */}
          {loading && (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              ))}
            </div>
          )}

          {/* Aucun résultat */}
          {!loading && !echec && liste.length === 0 && !cibleOccupee && (
            <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ivory text-gold"><Building2 size={26} /></span>
              <p className="mt-4 font-semibold text-slate-800">Aucune salle libre sur ce créneau</p>
              <p className="mt-1 text-sm text-slate-500">Essayez une autre heure, une durée plus courte ou retirez un filtre.</p>
            </div>
          )}

          {/* Cartes des salles */}
          {!loading && (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {liste.map((s) => {
                const amphi = s.type === 'AMPHITHEATRE'
                return (
                  <div key={s.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-gold hover:shadow-md">
                    <div className={`h-1.5 ${amphi ? 'bg-gold' : 'bg-bordeaux-600'}`} />
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-xl font-bold text-bordeaux-900">{s.nom}</h3>
                          <p className="mt-0.5 text-xs font-medium text-slate-500">{amphi ? 'Amphithéâtre' : 'Salle'}</p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Libre
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div className="rounded-xl bg-ivory px-3 py-2">
                          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Building2 size={13} className="text-gold" /> Bâtiment</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{s.batiment}{s.etage ? ` · étage ${s.etage}` : ''}</p>
                        </div>
                        <div className="rounded-xl bg-ivory px-3 py-2">
                          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Users size={13} className="text-gold" /> Capacité</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{s.capacite} places</p>
                        </div>
                      </div>

                      {amphi && (
                        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <ShieldCheck size={14} /> Validation de l'administration requise
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {s.equipements.map((e) => (
                          <span key={e.id} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">{e.nom}</span>
                        ))}
                      </div>

                      <div className="mt-auto flex gap-2 pt-5">
                        <button onClick={() => setAgendaId(s.id)} className={btnGhost + ' flex items-center gap-1.5'}>
                          <CalendarDays size={15} /> Agenda
                        </button>
                        <button onClick={() => setChoix(s)} className={btnPrimary + ' flex-1'}>
                          {amphi && role !== 'ADMIN' ? 'Envoyer une demande' : 'Réserver'}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {choix && (
        <ConfirmerReservation salle={choix} debut={debut} duree={duree} role={role}
          onClose={() => setChoix(null)} onDone={fini} onError={erreurReservation} />
      )}
      {agendaId !== null && <HistoriqueSalleModal salleId={agendaId} onClose={() => setAgendaId(null)} />}
      {popup && <PopupMessage {...popup} onClose={() => setPopup(null)} />}
    </div>
  )
}