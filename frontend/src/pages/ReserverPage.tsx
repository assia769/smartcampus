import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2, Users, ShieldCheck, CalendarDays } from 'lucide-react'
import Navbar from '../components/Navbar'
import { getAuth } from '../lib/auth'
import type { Salle } from '../lib/salles'
import { reservationsApi, jourISO, fmt } from '../lib/reservations'
import { Overlay, Label, inputCls, btnPrimary, btnGhost } from '../components/ui'
import PopupMessage, { type PopupProps } from '../components/PopupMessage'
import HistoriqueSalleModal from '../components/HistoriqueSalleModal'
import { getAlternatives, versIso } from '../api/planning'
import { controleCreneau, expliquer } from '../api/erreurs'

const DUREES = [30, 60, 90, 120, 180, 240]

type Popup = Omit<PopupProps, 'onClose'>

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

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-3xl font-bold text-bordeaux-900">Réserver une salle</h1>
          <div className="mt-2 h-0.5 w-16 bg-gold" />
          <p className="mt-3 text-sm text-slate-600">
            Choisissez un créneau : seules les salles libres sont affichées. Les amphithéâtres sont soumis à la
            validation de l'administration.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-5">
              <div>
                <Label>Date</Label>
                <input type="date" min={jourISO(0)} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <Label>Heure de début</Label>
                <input type="time" step={900} min="08:00" max="19:30" value={heure}
                  onChange={(e) => setHeure(e.target.value)} className={inputCls} />
              </div>
              <div>
                <Label>Durée</Label>
                <select value={duree} onChange={(e) => setDuree(Number(e.target.value))} className={inputCls}>
                  {DUREES.map((d) => (
                    <option key={d} value={d}>{d >= 60 ? `${d / 60} h${d % 60 ? ' 30' : ''}` : `${d} min`}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Type</Label>
                <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
                  <option value="">Tous</option>
                  <option value="SALLE">Salle</option>
                  <option value="AMPHITHEATRE">Amphithéâtre</option>
                </select>
              </div>
              <div>
                <Label>Capacité min.</Label>
                <input type="number" min={1} value={capaciteMin} onChange={(e) => setCapaciteMin(e.target.value)}
                  placeholder="Ex. 30" className={inputCls} />
              </div>
            </div>

            {nomsEquipements.length > 0 && (
              <div className="mt-4">
                <Label>Équipements nécessaires</Label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {nomsEquipements.map((nom) => {
                    const actif = equipements.includes(nom)
                    return (
                      <button key={nom} type="button" onClick={() => basculer(nom)} aria-pressed={actif}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          actif ? 'border-bordeaux-600 bg-bordeaux-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-gold'}`}>
                        {nom}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {cibleOccupee && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span>
                La salle choisie n'est pas disponible à ce créneau.{' '}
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

          {loading && <p className="mt-10 text-center text-slate-500">Recherche…</p>}
          {!loading && !echec && liste.length === 0 && !cibleOccupee && (
            <p className="mt-10 text-center text-slate-500">Aucune salle libre sur ce créneau.</p>
          )}

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {liste.map((s) => {
              const amphi = s.type === 'AMPHITHEATRE'
              return (
                <div key={s.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-bordeaux-900">{s.nom}</h3>
                    {amphi && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                        <ShieldCheck size={13} /> Validation requise
                      </span>
                    )}
                  </div>
                  <div className="mt-3 space-y-1 text-sm text-slate-600">
                    <p className="flex items-center gap-2">
                      <Building2 size={15} className="text-gold" /> Bâtiment {s.batiment}
                      {s.etage ? ` · étage ${s.etage}` : ''}
                    </p>
                    <p className="flex items-center gap-2">
                      <Users size={15} className="text-gold" /> {s.capacite} places
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {s.equipements.map((e) => (
                      <span key={e.id} className="rounded-md bg-ivory px-2 py-1 text-xs text-slate-700">{e.nom}</span>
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
              )
            })}
          </div>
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

function ConfirmerReservation({
  salle, debut, duree, role, onClose, onDone, onError,
}: {
  salle: Salle; debut: string; duree: number; role?: string
  onClose: () => void; onDone: (demande: boolean) => void; onError: (e: unknown) => void
}) {
  const amphi = salle.type === 'AMPHITHEATRE'
  const demande = amphi && role !== 'ADMIN'
  const [motif, setMotif] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (demande && !motif.trim()) return onError(new Error('Le motif est obligatoire pour un amphithéâtre'))
    setBusy(true)
    try {
      await reservationsApi.creer({ salleId: salle.id, dateDebut: debut, dureeMinutes: duree, motif })
      onDone(demande)
    } catch (err) {
      onError(err)
      setBusy(false)
    }
  }

  return (
    <Overlay title={demande ? 'Demande de réservation' : 'Confirmer la réservation'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl bg-ivory p-4 text-sm text-slate-700">
          <p className="font-semibold text-bordeaux-900">{salle.nom} · bâtiment {salle.batiment}</p>
          <p className="mt-1">{fmt(debut)} · {duree} min</p>
        </div>
        <div>
          <Label>Motif {demande ? '' : '(optionnel)'}</Label>
          <textarea rows={3} className={inputCls} value={motif} onChange={(e) => setMotif(e.target.value)}
            placeholder={demande ? 'Ex. : Conférence de rentrée' : ''} />
        </div>
        {demande && (
          <p className="text-xs text-slate-500">
            Votre demande restera « En attente » jusqu'à la décision de l'administration.
          </p>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnGhost}>Annuler</button>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? 'Envoi…' : demande ? 'Envoyer la demande' : 'Confirmer'}
          </button>
        </div>
      </form>
    </Overlay>
  )
}