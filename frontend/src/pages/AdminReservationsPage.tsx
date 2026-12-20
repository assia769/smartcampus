import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Building2, CalendarDays, ChevronDown, Package, Search, User, X } from 'lucide-react'
import Navbar from '../components/Navbar'
import { Overlay, ErrorBox, Label, inputCls, btnPrimary, btnGhost } from '../components/ui'
import {
  reservationsApi, STATUTS, fmt, fmtHeure, type Reservation, type StatutReservation,
} from '../lib/reservations'

type Filtre = '' | StatutReservation

const FILTRES: { key: Filtre; label: string }[] = [
  { key: '', label: 'Toutes' },
  { key: 'CONFIRMEE', label: 'Confirmées' },
  { key: 'EN_ATTENTE', label: 'En attente' },
  { key: 'ANNULEE', label: 'Annulées' },
  { key: 'REFUSEE', label: 'Refusées' },
]

const BARRE: Record<StatutReservation, string> = {
  CONFIRMEE: 'bg-emerald-500',
  EN_ATTENTE: 'bg-amber-400',
  REFUSEE: 'bg-red-400',
  ANNULEE: 'bg-slate-300',
}

export default function AdminReservationsPage() {
  const [q, setQ] = useState('')
  const [statut, setStatut] = useState<Filtre>('')
  const [items, setItems] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [ouvert, setOuvert] = useState<number | null>(null)

  const [cible, setCible] = useState<Reservation | null>(null)
  const [motif, setMotif] = useState('')
  const [modalError, setModalError] = useState('')
  const [busy, setBusy] = useState(false)

  async function charger() {
    setLoading(true)
    try {
      setItems(await reservationsApi.toutes(q))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const t = setTimeout(charger, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const nb = (k: Filtre) => (k === '' ? items.length : items.filter((r) => r.statut === k).length)
  const liste = statut ? items.filter((r) => r.statut === statut) : items

  const peutAnnuler = (r: Reservation) =>
    (r.statut === 'CONFIRMEE' || r.statut === 'EN_ATTENTE') && new Date(r.dateFin).getTime() > Date.now()

  function ouvrirAnnulation(r: Reservation) {
    setCible(r)
    setMotif('')
    setModalError('')
  }

  async function confirmerAnnulation() {
    if (!cible) return
    if (!motif.trim()) return setModalError('Le motif de l’annulation est obligatoire')
    setBusy(true)
    try {
      await reservationsApi.annulerAdmin(cible.id, motif.trim())
      setCible(null)
      setSuccess('Réservation annulée. L’utilisateur a été notifié et le matériel restitué au stock.')
      setTimeout(() => setSuccess(''), 5000)
      charger()
    } catch (e) {
      setModalError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          {/* En-tête */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gold">Administration</p>
              <h1 className="mt-1 font-display text-3xl font-bold text-bordeaux-900">Réservations</h1>
              <div className="mt-2 h-0.5 w-16 bg-gold" />
              <p className="mt-3 text-sm text-slate-600">Recherchez une réservation, consultez ses détails ou annulez-la.</p>
            </div>
            <Link to="/dashboard" className={btnGhost + ' flex items-center gap-2'}>
              <ArrowLeft size={16} /> Retour à l'accueil
            </Link>
          </div>

          {success && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>
          )}
          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {/* Recherche + filtres par statut */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher par demandeur, e-mail ou salle…" className={inputCls + ' !pl-9'} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {FILTRES.map((f) => (
                <button key={f.key} onClick={() => setStatut(f.key)} aria-pressed={statut === f.key}
                  className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                    statut === f.key
                      ? 'border-bordeaux-600 bg-bordeaux-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-gold'}`}>
                  {f.label} <span className={statut === f.key ? 'text-white/80' : 'text-slate-400'}>({nb(f.key)})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Liste */}
          {loading && (
            <div className="mt-5 space-y-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}
            </div>
          )}

          {!loading && liste.length === 0 && (
            <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ivory text-gold"><CalendarDays size={26} /></span>
              <p className="mt-4 font-semibold text-slate-800">Aucune réservation trouvée</p>
              <p className="mt-1 text-sm text-slate-500">Modifiez la recherche ou le filtre de statut.</p>
            </div>
          )}

          {!loading && (
            <ul className="mt-5 space-y-3">
              {liste.map((r) => {
                const st = STATUTS[r.statut]
                const amphi = r.typeSalle === 'AMPHITHEATRE'
                const detail = ouvert === r.id
                return (
                  <li key={r.id}
                    className="flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-gold hover:shadow-md">
                    <div className={`w-1.5 shrink-0 ${BARRE[r.statut]}`} />
                    <div className="min-w-0 flex-1 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 font-display text-lg font-bold text-bordeaux-900">
                            <Building2 size={17} className="text-gold" /> {r.salleNom}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">Bâtiment {r.batiment}{amphi ? ' · Amphithéâtre' : ''}</p>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span>
                      </div>

                      <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                        <p className="flex flex-wrap items-center gap-x-2">
                          <User size={15} className="text-gold" />
                          <span className="font-medium">{r.demandeurNom}</span>
                          <span className="text-xs text-slate-500">{r.demandeurEmail}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <CalendarDays size={15} className="text-gold" />
                          {fmt(r.dateDebut)} → {fmtHeure(r.dateFin)}
                        </p>
                      </div>

                      {r.materiels.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Package size={14} className="text-gold" />
                          {r.materiels.map((l) => (
                            <span key={l.materielId} className="rounded-full border border-slate-200 bg-ivory px-2.5 py-0.5 text-xs text-slate-700">
                              {l.designation} ×{l.quantite}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                        <button onClick={() => setOuvert(detail ? null : r.id)} aria-expanded={detail}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-gold">
                          Détails <ChevronDown size={14} className={`transition ${detail ? 'rotate-180' : ''}`} />
                        </button>
                        {peutAnnuler(r) && (
                          <button onClick={() => ouvrirAnnulation(r)}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50">
                            Annuler
                          </button>
                        )}
                      </div>

                      {detail && (
                        <div className="mt-4 space-y-1.5 rounded-xl bg-ivory px-4 py-3 text-xs text-slate-600">
                          <p><b>Créée le :</b> {fmt(r.dateCreation)}</p>
                          {r.motif && <p><b>Motif :</b> {r.motif}</p>}
                          {r.statut === 'REFUSEE' && r.motifRefus && <p><b>Motif du refus :</b> {r.motifRefus}</p>}
                          {r.statut === 'ANNULEE' && (
                            <p>
                              <b>Annulée</b>{r.annuleePar ? ` par ${r.annuleePar}` : ''}
                              {r.dateAnnulation ? ` le ${fmt(r.dateAnnulation)}` : ''}
                              {r.motifAnnulation ? ` — ${r.motifAnnulation}` : ''}
                            </p>
                          )}
                          {r.materiels.length === 0 && <p><b>Matériel :</b> aucun</p>}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {cible && (
        <Overlay title="Annuler la réservation" onClose={() => setCible(null)}>
          <div className="space-y-4">
            <div className="rounded-2xl border border-gold/40 bg-ivory p-4 text-sm text-slate-700">
              <p className="font-display text-lg font-bold text-bordeaux-900">{cible.salleNom}</p>
              <p className="mt-1">{cible.demandeurNom} · {fmt(cible.dateDebut)} → {fmtHeure(cible.dateFin)}</p>
            </div>
            <div>
              <Label>Motif de l'annulation</Label>
              <textarea rows={3} className={inputCls} value={motif} onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex. : Salle indisponible pour maintenance" />
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <X size={14} className="mt-0.5 shrink-0" />
              Le matériel réservé sera restitué au stock et l'utilisateur recevra une notification.
            </p>
            <ErrorBox message={modalError} />
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => setCible(null)} className={btnGhost}>Retour</button>
              <button type="button" onClick={confirmerAnnulation} disabled={busy} className={btnPrimary}>
                {busy ? 'Annulation…' : 'Confirmer l’annulation'}
              </button>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  )
}