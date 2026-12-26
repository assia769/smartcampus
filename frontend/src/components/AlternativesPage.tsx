import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft, Building2, CalendarDays, CheckCircle2, Clock, Hourglass, Search, ShieldCheck, Users,
} from 'lucide-react'
import Navbar from './Navbar'
import ConfirmerReservation from './ConfirmerReservation'
import CalendrierSemaine from './CalendrierSemaine'
import HistoriqueSalleModal from './HistoriqueSalleModal'
import PopupMessage from './PopupMessage'
import { Label, inputCls, btnPrimary, btnGhost } from './ui'
import { getAuth } from '../lib/auth'
import type { Salle } from '../lib/salles'
import {
  formatDate, getAlternatives, getSalles, versIso, type Alternatives, type Salle as SalleApi,
} from '../api/planning'
import { controleCreneau, expliquer, type Explication } from '../api/erreurs'

const DUREES = [30, 60, 90, 120, 150, 180, 240]
const libelleDuree = (m: number) =>
  m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`

type Popup = Explication & { type: 'erreur' | 'info' | 'succes' }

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

export default function AlternativesPage() {
  const role = getAuth()?.role
  const demain = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return formatDate(d) }, [])

  const [salles, setSalles] = useState<SalleApi[]>([])
  const [salleId, setSalleId] = useState<number | ''>('')
  const [date, setDate] = useState(demain)
  const [debut, setDebut] = useState('10:00')
  const [duree, setDuree] = useState(120)
  const [capacite, setCapacite] = useState('')
  const [equipements, setEquipements] = useState<string[]>([])

  const [resultat, setResultat] = useState<Alternatives | null>(null)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [chargement, setChargement] = useState(false)
  const [salleOuverte, setSalleOuverte] = useState<number | null>(null)
  const [choix, setChoix] = useState<SalleApi | null>(null)
  const [rafraichir, setRafraichir] = useState(0)

  useEffect(() => {
    getSalles().then(setSalles).catch((e: unknown) => setPopup({ type: 'erreur', ...expliquer(e) }))
  }, [])

  const tousEquipements = useMemo(
    () => [...new Set(salles.flatMap((s) => s.equipements.map((e) => e.nom)))].sort((a, b) => a.localeCompare(b)),
    [salles],
  )
  const bascule = (nom: string) =>
    setEquipements((l) => (l.includes(nom) ? l.filter((x) => x !== nom) : [...l, nom]))
  const salleChoisie = salles.find((s) => s.id === salleId)

  async function verifier() {
    const probleme = controleCreneau(date, debut, duree)
    if (probleme) { setPopup({ type: 'erreur', ...probleme }); return }
    setResultat(null)
    setChargement(true)
    try {
      setResultat(await getAlternatives({
        salleId: salleId === '' ? undefined : salleId,
        debut: versIso(date, debut),
        dureeMinutes: duree,
        capaciteMin: capacite ? Number(capacite) : undefined,
        equipements,
      }))
    } catch (e) {
      setPopup({ type: 'erreur', ...expliquer(e) })
    } finally {
      setChargement(false)
    }
  }

  // Réservation : même fenêtre de confirmation que la page « Réserver » (motif + matériel)
  function choisir(s: SalleApi) {
    const probleme = controleCreneau(date, debut, duree)
    if (probleme) { setPopup({ type: 'erreur', ...probleme }); return }
    setChoix(s)
  }

  function fini(demande: boolean) {
    const s = choix
    const jour = new Date(`${date}T${debut}`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    setChoix(null)
    setPopup({
      type: demande ? 'info' : 'succes',
      titre: demande ? 'Demande envoyée à l’administration' : 'Réservation confirmée',
      message: `${s?.nom} (bâtiment ${s?.batiment}), ${jour}, à partir de ${debut} · ${libelleDuree(duree)}.${
        demande ? ' Cet espace nécessite la validation d’un administrateur.' : ''}`,
      conseil: demande
        ? 'Vous verrez la décision (et le motif en cas de refus) dans « Mes réservations ».'
        : 'Annulation gratuite jusqu’à 1 heure avant le début.',
    })
    setResultat(null)
    setRafraichir((n) => n + 1)
  }

  function erreur(e: unknown) {
    setPopup({ type: 'erreur', ...expliquer(e) })
    if (/déjà réservé|hors service/i.test((e as Error).message ?? '')) {
      setChoix(null)
      void verifier()
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          {/* En-tête + retour */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gold">Planning</p>
              <h1 className="mt-1 font-display text-3xl font-bold text-bordeaux-900">Planning et disponibilités</h1>
              <div className="mt-2 h-0.5 w-16 bg-gold" />
              <p className="mt-3 max-w-2xl text-sm text-slate-600">
                Vérifiez une salle sur un créneau : si elle est prise, nous proposons des salles libres équivalentes.
                Le calendrier ci-dessous montre toutes les réservations de la semaine.
              </p>
            </div>
            <Link to="/dashboard" className={btnGhost + ' flex items-center gap-2'}>
              <ArrowLeft size={16} /> Retour à l'accueil
            </Link>
          </div>

          {/* Recherche */}
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <Champ icone={<Building2 size={14} />} titre="Salle souhaitée">
                  <select className={inputCls} value={salleId}
                    onChange={(e) => setSalleId(e.target.value ? Number(e.target.value) : '')}>
                    <option value="">Aucune (chercher toutes les salles libres)</option>
                    {salles.filter((s) => s.etat === 'DISPONIBLE').map((s) => <option key={s.id} value={s.id}>{s.nom} · {s.batiment} · {s.capacite} places</option>)}
                  </select>
                </Champ>
              </div>
              <Champ icone={<CalendarDays size={14} />} titre="Date">
                <input type="date" className={inputCls} value={date} min={formatDate(new Date())}
                  onChange={(e) => setDate(e.target.value)} />
              </Champ>
              <div className="grid grid-cols-2 gap-3">
                <Champ icone={<Clock size={14} />} titre="Début">
                  <input type="time" className={inputCls} value={debut} min="08:00" max="19:30" step={1800}
                    onChange={(e) => setDebut(e.target.value)} />
                </Champ>
                <Champ icone={<Hourglass size={14} />} titre="Durée">
                  <select className={inputCls} value={duree} onChange={(e) => setDuree(Number(e.target.value))}>
                    {DUREES.map((d) => <option key={d} value={d}>{libelleDuree(d)}</option>)}
                  </select>
                </Champ>
              </div>
              <Champ icone={<Users size={14} />} titre="Places nécessaires">
                <input type="number" min={1} className={inputCls} placeholder="Celles de la salle choisie"
                  value={capacite} onChange={(e) => setCapacite(e.target.value)} />
              </Champ>
            </div>

            {tousEquipements.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <Label>Équipements nécessaires</Label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {tousEquipements.map((nom) => {
                    const actif = equipements.includes(nom)
                    return (
                      <button key={nom} type="button" onClick={() => bascule(nom)} aria-pressed={actif}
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

            <button onClick={verifier} disabled={chargement} className={btnPrimary + ' mt-5 flex items-center gap-2'}>
              <Search size={16} /> {chargement ? 'Recherche…' : 'Vérifier la disponibilité'}
            </button>
          </section>

          {/* Résultat */}
          {resultat && (
            <section className="mt-6 space-y-5">
              {salleId !== '' && !resultat.salleOccupee ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
                  <p className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                    <CheckCircle2 size={18} /> Cette salle est libre sur tout le créneau.
                  </p>
                  {salleChoisie && (
                    <button onClick={() => choisir(salleChoisie)} className={btnPrimary}>Réserver cette salle</button>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
                  {salleId !== '' && <b>Cette salle est déjà réservée sur ce créneau. </b>}
                  {resultat.alternatives.length > 0
                    ? `Salles libres de ${resultat.capaciteDemandee} places ou plus :`
                    : 'Aucune salle libre ne correspond à ces critères. Essayez une autre heure, moins de places ou moins d’équipements.'}
                </div>
              )}

              {resultat.alternatives.length > 0 && (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {resultat.alternatives.map((a) => {
                    const amphi = a.salle.type === 'AMPHITHEATRE'
                    return (
                      <div key={a.salle.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-gold hover:shadow-md">
                        <div className={`h-1.5 ${amphi ? 'bg-gold' : 'bg-bordeaux-600'}`} />
                        <div className="flex flex-1 flex-col p-5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-xl font-bold text-bordeaux-900">{a.salle.nom}</h3>
                            {a.memeBatiment && (
                              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                                Même bâtiment
                              </span>
                            )}
                          </div>
                          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-xl bg-ivory px-3 py-2">
                              <p className="flex items-center gap-1.5 text-xs text-slate-500"><Building2 size={13} className="text-gold" /> Bâtiment</p>
                              <p className="mt-0.5 font-semibold text-slate-800">{a.salle.batiment}{a.salle.etage ? ` · étage ${a.salle.etage}` : ''}</p>
                            </div>
                            <div className="rounded-xl bg-ivory px-3 py-2">
                              <p className="flex items-center gap-1.5 text-xs text-slate-500"><Users size={13} className="text-gold" /> Capacité</p>
                              <p className="mt-0.5 font-semibold text-slate-800">
                                {a.salle.capacite} places{a.placesEnPlus > 0 ? ` (+${a.placesEnPlus})` : ''}
                              </p>
                            </div>
                          </div>
                          {amphi && (
                            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                              <ShieldCheck size={14} /> Validation de l'administration requise
                            </p>
                          )}
                          {a.salle.equipements.length > 0 && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {a.salle.equipements.map((e) => (
                                <span key={e.id} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">{e.nom}</span>
                              ))}
                            </div>
                          )}
                          <div className="mt-auto flex gap-2 pt-5">
                            <button onClick={() => setSalleOuverte(a.salle.id)} className={btnGhost + ' flex items-center gap-1.5'}>
                              <CalendarDays size={15} /> Agenda
                            </button>
                            <button onClick={() => choisir(a.salle)} className={btnPrimary + ' flex-1'}>
                              {amphi && role !== 'ADMIN' ? 'Envoyer une demande' : 'Réserver'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* Calendrier de la semaine */}
          <h2 className="mt-10 font-display text-xl font-bold text-bordeaux-900">Calendrier de la semaine</h2>
          <div className="mt-3">
            <CalendrierSemaine rafraichir={rafraichir} />
          </div>
        </div>
      </div>

      {choix && (
        <ConfirmerReservation salle={choix as unknown as Salle} debut={`${date}T${debut}`} duree={duree} role={role}
          onClose={() => setChoix(null)} onDone={fini} onError={erreur} />
      )}
      {salleOuverte !== null && <HistoriqueSalleModal salleId={salleOuverte} onClose={() => setSalleOuverte(null)} />}
      {popup && <PopupMessage {...popup} onClose={() => setPopup(null)} />}
    </div>
  )
}