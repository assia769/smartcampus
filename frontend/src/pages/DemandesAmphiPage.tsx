import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Building2, CalendarDays, CheckCircle2, FileText, Package, ShieldCheck, User,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import PopupMessage from '../components/PopupMessage'
import { Overlay, Label, inputCls, btnGhost, btnDanger } from '../components/ui'
import {
  getDemandesEnAttente, heure, refuserDemande, validerDemande, type ReservationResp,
} from '../api/planning'
import { expliquer, type Explication } from '../api/erreurs'

type Popup = Explication & { type: 'erreur' | 'info' | 'succes' }
// Le serveur renvoie aussi le matériel demandé ; on l'affiche pour que l'admin sache ce qui sera déduit du stock
type Demande = ReservationResp & { materiels?: { materielId: number; designation: string; quantite: number }[] }

const jourLong = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export default function DemandesAmphiPage() {
  const [demandes, setDemandes] = useState<Demande[] | null>(null)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [aRefuser, setARefuser] = useState<Demande | null>(null)
  const [motif, setMotif] = useState('')
  const [enCours, setEnCours] = useState<number | null>(null)

  const charger = useCallback(async () => {
    try {
      setDemandes((await getDemandesEnAttente()) as Demande[])
    } catch (e) {
      setDemandes([])
      setPopup({ type: 'erreur', ...expliquer(e) })
    }
  }, [])

  useEffect(() => { void charger() }, [charger])

  async function valider(d: Demande) {
    setEnCours(d.id)
    try {
      await validerDemande(d.id)
      setPopup({
        type: 'succes', titre: 'Demande validée',
        message: `${d.salleNom}, ${jourLong(d.dateDebut)}, de ${heure(d.dateDebut)} à ${heure(d.dateFin)}, pour ${d.demandeurNom}.`,
        conseil: 'La réservation est confirmée : le créneau est maintenant bloqué pour les autres utilisateurs.',
      })
    } catch (e) {
      setPopup({ type: 'erreur', ...expliquer(e) })
    } finally {
      setEnCours(null)
      await charger()
    }
  }

  async function confirmerRefus() {
    if (!aRefuser || !motif.trim()) return
    const d = aRefuser
    setEnCours(d.id)
    try {
      await refuserDemande(d.id, motif.trim())
      setARefuser(null)
      setMotif('')
      setPopup({
        type: 'info', titre: 'Demande refusée',
        message: `La demande de ${d.demandeurNom} pour ${d.salleNom} a été refusée.`,
        conseil: 'Le motif saisi sera visible par le demandeur dans « Mes réservations ».',
      })
    } catch (e) {
      setARefuser(null)
      setPopup({ type: 'erreur', ...expliquer(e) })
    } finally {
      setEnCours(null)
      await charger()
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-5xl">
          {/* En-tête */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gold">Administration</p>
              <h1 className="mt-1 flex flex-wrap items-center gap-3 font-display text-3xl font-bold text-bordeaux-900">
                Demandes d'amphithéâtre
                {demandes !== null && demandes.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-3 py-1 font-sans text-sm font-semibold text-amber-800">
                    {demandes.length} en attente
                  </span>
                )}
              </h1>
              <div className="mt-2 h-0.5 w-16 bg-gold" />
              <p className="mt-3 text-sm text-slate-600">
                Amphithéâtres demandés par les enseignants et les étudiants, à accepter ou refuser.
              </p>
            </div>
            <Link to="/dashboard" className={btnGhost + ' flex items-center gap-2'}>
              <ArrowLeft size={16} /> Retour à l'accueil
            </Link>
          </div>

          {/* Chargement */}
          {demandes === null && (
            <div className="mt-6 space-y-4">
              {[0, 1].map((i) => <div key={i} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}
            </div>
          )}

          {/* Rien à traiter */}
          {demandes?.length === 0 && (
            <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={28} /></span>
              <p className="mt-4 font-semibold text-slate-800">Aucune demande en attente</p>
              <p className="mt-1 text-sm text-slate-500">Tout est à jour. Les nouvelles demandes apparaîtront ici et dans la cloche.</p>
            </div>
          )}

          {/* Demandes */}
          <ul className="mt-6 space-y-4">
            {demandes?.map((d) => (
              <li key={d.id}
                className="flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-gold hover:shadow-md">
                <div className="w-1.5 shrink-0 bg-amber-400" />
                <div className="min-w-0 flex-1 p-5 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 font-display text-xl font-bold text-bordeaux-900">
                        <Building2 size={19} className="text-gold" /> {d.salleNom}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">Bâtiment {d.batiment} · Amphithéâtre</p>
                    </div>
                    <span className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
                      <ShieldCheck size={13} /> En attente
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-xl bg-ivory px-4 py-3">
                      <p className="flex items-center gap-1.5 text-xs text-slate-500"><User size={13} className="text-gold" /> Demandeur</p>
                      <p className="mt-0.5 font-semibold text-slate-800">{d.demandeurNom}</p>
                      <p className="text-xs text-slate-500">{d.demandeurEmail}</p>
                    </div>
                    <div className="rounded-xl bg-ivory px-4 py-3">
                      <p className="flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays size={13} className="text-gold" /> Créneau</p>
                      <p className="mt-0.5 font-semibold capitalize text-slate-800">{jourLong(d.dateDebut)}</p>
                      <p className="text-xs text-slate-500">de {heure(d.dateDebut)} à {heure(d.dateFin)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-100 px-4 py-3 text-sm text-slate-700">
                    <FileText size={15} className="mt-0.5 shrink-0 text-gold" />
                    <p><span className="font-medium">Motif : </span>{d.motif ?? <i className="text-slate-400">non renseigné</i>}</p>
                  </div>

                  {d.materiels && d.materiels.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-slate-600">
                        <Package size={14} className="text-gold" /> Matériel demandé :
                      </span>
                      {d.materiels.map((l) => (
                        <span key={l.materielId} className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-slate-700">
                          {l.designation} ×{l.quantite}
                        </span>
                      ))}
                      <span className="text-slate-400">· déduit du stock à la validation</span>
                    </div>
                  )}

                  {d.conflit && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      Conflit : une réservation confirmée occupe déjà ce créneau. Vous ne pourrez pas valider cette demande.
                    </p>
                  )}

                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button onClick={() => { setARefuser(d); setMotif('') }} disabled={enCours === d.id}
                      className="rounded-xl border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50">
                      Refuser
                    </button>
                    <button onClick={() => valider(d)} disabled={enCours === d.id || d.conflit}
                      className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50">
                      {enCours === d.id ? 'Traitement…' : 'Valider'}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {aRefuser && (
        <Overlay title="Refuser la demande" onClose={() => setARefuser(null)}>
          <div className="space-y-4">
            <div className="rounded-2xl border border-gold/40 bg-ivory p-4 text-sm text-slate-700">
              <p className="font-display text-lg font-bold text-bordeaux-900">{aRefuser.salleNom}</p>
              <p className="mt-1">
                {aRefuser.demandeurNom} · {jourLong(aRefuser.dateDebut)}, {heure(aRefuser.dateDebut)} à {heure(aRefuser.dateFin)}
              </p>
            </div>
            <div>
              <Label>Motif du refus (obligatoire)</Label>
              <textarea autoFocus rows={4} maxLength={500} className={inputCls} value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex. : l'amphithéâtre est réservé pour un examen ce jour-là." />
              <p className="mt-1 text-right text-xs text-slate-400">{motif.length}/500</p>
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => setARefuser(null)} className={btnGhost}>Annuler</button>
              <button type="button" onClick={confirmerRefus} disabled={!motif.trim() || enCours === aRefuser.id}
                className={btnDanger + ' disabled:opacity-50'}>
                Confirmer le refus
              </button>
            </div>
          </div>
        </Overlay>
      )}

      {popup && <PopupMessage {...popup} onClose={() => setPopup(null)} />}
    </div>
  )
}