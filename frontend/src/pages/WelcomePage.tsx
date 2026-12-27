import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, Bell, Building2, CalendarCheck, CalendarPlus, ClipboardList,
  Clock, Hourglass, MessageSquare, Package, ShieldCheck, Star, Users, Wrench,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import { getAuth, roleLabels } from '../lib/auth'
import { reservationsApi, fmt, fmtHeure, type Reservation } from '../lib/reservations'
import { notificationsApi, type Notif } from '../lib/notifications'
import { chargerStock, SEUIL_STOCK_FAIBLE, type ArticleStock } from '../lib/accueil'
import EchecsNotifications from '../components/EchecsNotifications'
import { incidentsApi, TYPES_INCIDENT, type Incident } from '../lib/incidents'
import { feedbackApi, type FeedbackListe } from '../lib/feedback'

const SOUS_TITRES: Record<string, string> = {
  ADMIN: 'Pilotez les salles, les demandes d’amphithéâtre et les réservations du campus.',
  SUPERVISEUR: 'Suivez l’état du stock de matériel et anticipez les ruptures.',
  ENSEIGNANT: 'Trouvez une salle libre et réservez-la en quelques clics.',
  ETUDIANT: 'Trouvez une salle libre et réservez-la en quelques clics.',
}

const parDate = (a: Reservation, b: Reservation) =>
  new Date(a.dateDebut).getTime() - new Date(b.dateDebut).getTime()

function dans(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'En cours'
  const h = Math.floor(ms / 3600000)
  if (h < 1) return `Dans ${Math.max(1, Math.round(ms / 60000))} min`
  if (h < 24) return `Dans ${h} h`
  const j = Math.floor(h / 24)
  return `Dans ${j} jour${j > 1 ? 's' : ''}`
}

/* ---------- Briques d'interface ---------- */

function Hero({ nom, role }: { nom: string; role: string }) {
  const salut = new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-bordeaux-900 via-bordeaux-900 to-bordeaux-600 p-8 text-white shadow-lg md:p-10">
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 right-24 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
      <p className="relative text-sm capitalize text-ivory/80">{date}</p>
      <h1 className="relative mt-2 font-display text-3xl font-bold md:text-4xl">{salut}, {nom}</h1>
      <div className="relative mt-3 h-0.5 w-16 bg-gold" />
      <p className="relative mt-4 max-w-xl text-sm text-ivory/90">{SOUS_TITRES[role] ?? 'Bienvenue sur SmartCampus.'}</p>
      <span className="relative mt-5 inline-flex rounded-full border border-gold/60 bg-white/10 px-3 py-1 text-xs font-semibold text-gold">
        {roleLabels[role] ?? role}
      </span>
    </section>
  )
}

function StatCard({ icone, label, valeur, accent = 'bg-bordeaux-600/10 text-bordeaux-600', to }: {
  icone: ReactNode; label: string; valeur: string | number; accent?: string; to?: string
}) {
  const contenu = (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-gold hover:shadow-md">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${accent}`}>{icone}</span>
      <div>
        <p className="text-2xl font-bold text-slate-900">{valeur}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  )
  return to ? <Link to={to}>{contenu}</Link> : contenu
}

function Carte({ titre, icone, action, children }: {
  titre: string; icone: ReactNode; action?: { to: string; label: string }; children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-bordeaux-900">
          <span className="text-gold">{icone}</span>{titre}
        </h2>
        {action && (
          <Link to={action.to} className="flex items-center gap-1 text-sm font-medium text-bordeaux-600 hover:underline">
            {action.label} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Vide({ texte }: { texte: string }) {
  return <p className="rounded-xl bg-ivory px-4 py-6 text-center text-sm text-slate-500">{texte}</p>
}

function Raccourci({ to, icone, titre, texte }: { to: string; icone: ReactNode; titre: string; texte: string }) {
  return (
    <Link to={to}
      className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-gold hover:shadow-md">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bordeaux-600/10 text-bordeaux-600 transition group-hover:bg-bordeaux-600 group-hover:text-white">
        {icone}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900">{titre}</span>
        <span className="block text-sm text-slate-500">{texte}</span>
      </span>
      <ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-gold" />
    </Link>
  )
}

/* ---------- Étudiant / Enseignant ---------- */

function UtilisateurAccueil() {
  const [items, setItems] = useState<Reservation[] | null>(null)
  const [notifs, setNotifs] = useState<Notif[]>([])

  useEffect(() => {
    reservationsApi.mes().then(setItems).catch(() => setItems([]))
    notificationsApi.lister().then(setNotifs).catch(() => setNotifs([]))
  }, [])

  const chargement = items === null
  const maintenant = Date.now()
  const avenir = (items ?? [])
    .filter((r) => r.statut === 'CONFIRMEE' && new Date(r.dateFin).getTime() > maintenant)
    .sort(parDate)
  const attente = (items ?? []).filter((r) => r.statut === 'EN_ATTENTE')
  const prochaine = avenir[0]
  const nonLues = notifs.filter((n) => !n.lue).length

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icone={<CalendarCheck size={22} />} label="Réservations à venir" valeur={chargement ? '…' : avenir.length} to="/reservations" />
        <StatCard icone={<Hourglass size={22} />} label="En attente de validation" valeur={chargement ? '…' : attente.length}
          accent="bg-amber-100 text-amber-700" to="/reservations" />
        <StatCard icone={<Bell size={22} />} label="Notifications non lues" valeur={nonLues} accent="bg-emerald-100 text-emerald-700" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Carte titre="Prochaine réservation" icone={<CalendarCheck size={18} />}
            action={{ to: '/reservations', label: 'Mes réservations' }}>
            {prochaine ? (
              <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-ivory p-5">
                <div>
                  <p className="font-display text-xl font-bold text-bordeaux-900">{prochaine.salleNom}</p>
                  <p className="text-sm text-slate-600">
                    Bâtiment {prochaine.batiment}{prochaine.typeSalle === 'AMPHITHEATRE' ? ' · Amphithéâtre' : ''}
                  </p>
                  <p className="mt-2 flex items-center gap-2 text-sm font-medium text-slate-800">
                    <Clock size={15} className="text-gold" />{fmt(prochaine.dateDebut)} → {fmtHeure(prochaine.dateFin)}
                  </p>
                  {prochaine.materiels.length > 0 && (
                    <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <Package size={13} className="text-gold" />
                      {prochaine.materiels.map((l) => `${l.designation} ×${l.quantite}`).join(', ')}
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-bordeaux-600 px-4 py-1.5 text-sm font-semibold text-white">
                  {dans(prochaine.dateDebut)}
                </span>
              </div>
            ) : (
              <Vide texte={chargement ? 'Chargement…' : 'Aucune réservation à venir. Réservez une salle pour commencer.'} />
            )}
          </Carte>

          <Carte titre="Notifications récentes" icone={<Bell size={18} />}>
            {notifs.length === 0 ? (
              <Vide texte="Aucune notification pour le moment." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifs.slice(0, 3).map((n) => (
                  <li key={n.id} className="flex gap-3 py-3">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.lue ? 'bg-slate-300' : 'bg-bordeaux-600'}`} />
                    <div>
                      <p className={`text-sm text-slate-800 ${n.lue ? 'font-medium' : 'font-bold'}`}>{n.sujet}</p>
                      <p className="text-xs text-slate-600">{n.message}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{fmt(n.dateCreation)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
        </div>

        <div className="space-y-4">
          <Link to="/reserver"
            className="group flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-bordeaux-600 to-bordeaux-900 p-6 text-white shadow-md transition hover:shadow-lg">
            <span>
              <span className="flex items-center gap-2 font-display text-xl font-bold"><CalendarPlus size={22} className="text-gold" /> Réserver une salle</span>
              <span className="mt-1 block text-sm text-ivory/80">Choisissez un créneau, une salle, du matériel.</span>
            </span>
            <ArrowRight className="transition group-hover:translate-x-1" />
          </Link>
          <Raccourci to="/salles" icone={<Building2 size={22} />} titre="Salles" texte="Parcourir les salles et leurs équipements" />
          <Raccourci to="/planning" icone={<CalendarCheck size={22} />} titre="Planning" texte="Calendrier de la semaine, salles alternatives" />
          <Raccourci to="/reservations" icone={<ClipboardList size={22} />} titre="Mes réservations" texte="À venir, en attente, historique" />
        </div>
      </div>
    </>
  )
}

/* ---------- Superviseur ---------- */

function SuperviseurAccueil() {
  const [stock, setStock] = useState<ArticleStock[] | null>(null)

  useEffect(() => {
    chargerStock().then(setStock).catch(() => setStock([]))
  }, [])

  const chargement = stock === null
  const articles = stock ?? []
  const faibles = articles.filter((a) => a.quantiteDisponible < SEUIL_STOCK_FAIBLE)
    .sort((a, b) => a.quantiteDisponible - b.quantiteDisponible)
  const defectueux = articles.filter((a) => a.etat === 'DEFECTUEUX').length
  const unites = articles.reduce((s, a) => s + a.quantiteDisponible, 0)

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icone={<Package size={22} />} label="Articles en stock" valeur={chargement ? '…' : articles.length} to="/stock" />
        <StatCard icone={<ClipboardList size={22} />} label="Unités disponibles" valeur={chargement ? '…' : unites}
          accent="bg-emerald-100 text-emerald-700" to="/stock" />
        <StatCard icone={<AlertTriangle size={22} />} label="Stock faible" valeur={chargement ? '…' : faibles.length}
          accent="bg-red-100 text-red-700" to="/stock" />
        <StatCard icone={<Wrench size={22} />} label="Articles défectueux" valeur={chargement ? '…' : defectueux}
          accent="bg-amber-100 text-amber-700" to="/stock" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Carte titre="Articles à faible stock" icone={<AlertTriangle size={18} />}
            action={{ to: '/stock', label: 'Gérer le matériel' }}>
            {faibles.length === 0 ? (
              <Vide texte={chargement ? 'Chargement…' : 'Aucun article sous le seuil : le stock est confortable.'} />
            ) : (
              <ul className="space-y-4">
                {faibles.slice(0, 6).map((a) => {
                  const pct = a.quantiteTotale > 0 ? Math.round((a.quantiteDisponible / a.quantiteTotale) * 100) : 0
                  return (
                    <li key={a.id}>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">{a.designation}</span>
                        <span className="font-semibold text-red-600">{a.quantiteDisponible} / {a.quantiteTotale}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-red-500" style={{ width: `${Math.max(pct, 4)}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Carte>
        </div>
        <div className="space-y-4">
          <Raccourci to="/stock" icone={<Package size={22} />} titre="Gérer le matériel" texte="Entrées, retraits, état des articles" />
          <Raccourci to="/salles" icone={<Building2 size={22} />} titre="Salles" texte="Consulter les salles et leurs équipements" />
        </div>
      </div>
    </>
  )
}

/* ---------- Administrateur ---------- */

function AdminAccueil() {
  const [toutes, setToutes] = useState<Reservation[] | null>(null)
  const [attente, setAttente] = useState<Reservation[] | null>(null)
    const [stock, setStock] = useState<ArticleStock[] | null>(null)
  const [incidents, setIncidents] = useState<Incident[] | null>(null)
  const [feedbacks, setFeedbacks] = useState<FeedbackListe | null>(null)

  useEffect(() => {
    reservationsApi.toutes().then(setToutes).catch(() => setToutes([]))
    reservationsApi.enAttente().then(setAttente).catch(() => setAttente([]))
    chargerStock().then(setStock).catch(() => setStock([]))
    incidentsApi
      .lister({ salleId: '', type: '', statut: 'OUVERT', du: '', au: '' })
      .then(setIncidents)
      .catch(() => setIncidents([]))
    feedbackApi.liste().then(setFeedbacks).catch(() => setFeedbacks(null))
  }, [])

  const chargement = toutes === null || attente === null
  const maintenant = Date.now()
  const aujourdhui = new Date().toDateString()
  const duJour = (toutes ?? [])
    .filter((r) => r.statut === 'CONFIRMEE' && new Date(r.dateDebut).toDateString() === aujourdhui)
    .sort(parDate)
  const enCours = duJour.filter((r) => new Date(r.dateDebut).getTime() <= maintenant && new Date(r.dateFin).getTime() > maintenant).length
  const faibles = (stock ?? []).filter((a) => a.quantiteDisponible < SEUIL_STOCK_FAIBLE).length

  return (
    <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icone={<ShieldCheck size={22} />} label="Demandes d'amphi en attente" valeur={chargement ? '…' : (attente ?? []).length}
          accent="bg-amber-100 text-amber-700" to="/demandes" />
        <StatCard icone={<CalendarCheck size={22} />} label="Réservations aujourd'hui" valeur={chargement ? '…' : duJour.length} to="/admin/reservations" />
        <StatCard icone={<Clock size={22} />} label="En cours maintenant" valeur={chargement ? '…' : enCours}
          accent="bg-emerald-100 text-emerald-700" to="/admin/reservations" />
        <StatCard icone={<AlertTriangle size={22} />} label="Articles en stock faible" valeur={stock === null ? '…' : faibles}
          accent="bg-red-100 text-red-700" to="/stock" />
                <StatCard icone={<Wrench size={22} />} label="Incidents ouverts" valeur={incidents === null ? '…' : incidents.length}
          accent="bg-red-100 text-red-700" to="/admin/incidents" />
      </div>
      <EchecsNotifications />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Carte titre="Demandes d'amphithéâtre à traiter" icone={<ShieldCheck size={18} />}
            action={{ to: '/demandes', label: 'Tout voir' }}>
            {(attente ?? []).length === 0 ? (
              <Vide texte={chargement ? 'Chargement…' : 'Aucune demande en attente. Tout est à jour.'} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {(attente ?? []).slice(0, 4).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{r.salleNom} · {r.demandeurNom}</p>
                      <p className="text-xs text-slate-500">{fmt(r.dateDebut)} → {fmtHeure(r.dateFin)}{r.motif ? ` · ${r.motif}` : ''}</p>
                      {r.conflit && <p className="mt-0.5 text-xs font-medium text-amber-700">Conflit avec une réservation confirmée</p>}
                    </div>
                    <Link to="/demandes" className="rounded-lg bg-bordeaux-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-bordeaux-700">
                      Traiter
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Carte>

          <Carte titre="Réservations du jour" icone={<CalendarCheck size={18} />}
            action={{ to: '/admin/reservations', label: 'Toutes les réservations' }}>
            {duJour.length === 0 ? (
              <Vide texte={chargement ? 'Chargement…' : 'Aucune réservation confirmée aujourd’hui.'} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {duJour.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="font-medium text-slate-800">{r.salleNom}</span>
                    <span className="text-slate-500">{r.demandeurNom}</span>
                    <span className="font-semibold text-bordeaux-900">{fmtHeure(r.dateDebut)} → {fmtHeure(r.dateFin)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Carte>

                    <Carte titre="Incidents ouverts" icone={<Wrench size={18} />}
            action={{ to: '/admin/incidents', label: 'Tous les incidents' }}>
            {(incidents ?? []).length === 0 ? (
              <Vide texte={incidents === null ? 'Chargement…' : 'Aucun incident ouvert.'} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {(incidents ?? []).slice(0, 4).map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {i.salleNom} · {TYPES_INCIDENT[i.type] ?? i.type}
                      </p>
                      <p className="text-xs text-slate-500">{i.declarantNom} · {fmt(i.dateCreation)}</p>
                    </div>
                    <Link to="/admin/incidents"
                      className="rounded-lg bg-bordeaux-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-bordeaux-700">
                      Traiter
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Carte>

          <Carte titre="Derniers feedbacks" icone={<MessageSquare size={18} />}
            action={{ to: '/admin/feedbacks', label: 'Tous les feedbacks' }}>
            {!feedbacks || feedbacks.items.length === 0 ? (
              <Vide texte={feedbacks === null ? 'Chargement…' : 'Aucun feedback pour le moment.'} />
            ) : (
              <>
                <p className="mb-3 text-sm text-slate-600">
                  Moyenne : <span className="font-bold text-bordeaux-900">{feedbacks.moyenne.toFixed(1)} / 5</span> sur {feedbacks.total} avis
                </p>
                <ul className="divide-y divide-slate-100">
                  {feedbacks.items.slice(0, 3).map((f) => (
                    <li key={f.id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-800">{f.auteurNom}</p>
                        <span className="flex items-center gap-1 text-sm font-semibold text-bordeaux-900">
                          {f.note} <Star size={14} className="fill-gold text-gold" />
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{f.commentaire ?? '—'}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{fmt(f.dateCreation)}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Carte>
        </div>

        <div className="space-y-4">
          <Raccourci to="/admin/reservations" icone={<ClipboardList size={22} />} titre="Réservations" texte="Rechercher, consulter, annuler" />
          <Raccourci to="/salles" icone={<Building2 size={22} />} titre="Salles" texte="Catalogue, équipements, état" />
          <Raccourci to="/admin/users" icone={<Users size={22} />} titre="Utilisateurs" texte="Créer des comptes, gérer les rôles" />
          <Raccourci to="/stock" icone={<Package size={22} />} titre="Matériel" texte="Stock et mouvements" />
        </div>
      </div>
    </>
  )
}

/* ---------- Page ---------- */

export default function WelcomePage() {
  const auth = getAuth()
  const role = auth?.role ?? ''
  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl space-y-8">
          <Hero nom={auth?.nom ?? ''} role={role} />
          {role === 'ADMIN' ? <AdminAccueil /> : role === 'SUPERVISEUR' ? <SuperviseurAccueil /> : <UtilisateurAccueil />}
        </div>
      </div>
    </div>
  )
}