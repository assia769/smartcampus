import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, CalendarDays, Clock, Minus, Plus, Search, ShieldCheck, X } from 'lucide-react'
import type { Salle } from '../lib/salles'
import { reservationsApi, type MaterielDispo } from '../lib/reservations'
import { Overlay, Label, inputCls, btnPrimary, btnGhost } from './ui'

const ETATS: Record<string, { label: string; cls: string }> = {
  BON: { label: 'Bon état', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  USAGE: { label: 'Usagé', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
}

const libelleDuree = (m: number) =>
  m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`

export default function ConfirmerReservation({
  salle, debut, duree, role, onClose, onDone, onError,
}: {
  salle: Salle; debut: string; duree: number; role?: string
  onClose: () => void; onDone: (demande: boolean) => void; onError: (e: unknown) => void
}) {
  const amphi = salle.type === 'AMPHITHEATRE'
  const demande = amphi && role !== 'ADMIN'
  const [motif, setMotif] = useState('')
  const [materiels, setMateriels] = useState<MaterielDispo[]>([])
  const [quantites, setQuantites] = useState<Record<number, number>>({})
  const [recherche, setRecherche] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    reservationsApi.materiel().then(setMateriels).catch(() => setMateriels([]))
  }, [])

  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase()
    return q ? materiels.filter((m) => m.designation.toLowerCase().includes(q)) : materiels
  }, [materiels, recherche])

  const choisis = materiels.filter((m) => (quantites[m.id] ?? 0) > 0)
  const totalUnites = choisis.reduce((s, m) => s + (quantites[m.id] ?? 0), 0)

  function fixer(m: MaterielDispo, q: number) {
    const v = Math.max(0, Math.min(m.quantiteDisponible, q))
    setQuantites((prev) => ({ ...prev, [m.id]: v }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (demande && !motif.trim()) return onError(new Error('Le motif est obligatoire pour un amphithéâtre'))
    const lignes = choisis.map((m) => ({ materielId: m.id, quantite: quantites[m.id] }))
    setBusy(true)
    try {
      await reservationsApi.creer({
        salleId: salle.id, dateDebut: debut, dureeMinutes: duree, motif, materiels: lignes,
      })
      onDone(demande)
    } catch (err) {
      onError(err)
      setBusy(false)
    }
  }

  const d = new Date(debut)
  const f = new Date(d.getTime() + duree * 60000)
  const hh = (x: Date) => x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const puce = 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1'

  return (
    <Overlay title={demande ? 'Demande de réservation' : 'Confirmer la réservation'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        {/* Résumé */}
        <div className="rounded-2xl border border-gold/40 bg-ivory p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-2 font-display text-lg font-bold text-bordeaux-900">
              <Building2 size={18} className="text-gold" /> {salle.nom}
            </p>
            {amphi && (
              <span className="flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                <ShieldCheck size={12} /> Validation requise
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Bâtiment {salle.batiment}{salle.etage ? ` · étage ${salle.etage}` : ''} · {salle.capacite} places
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-slate-700">
            <span className={puce}><CalendarDays size={13} className="text-gold" /><span className="capitalize">{jour}</span></span>
            <span className={puce}><Clock size={13} className="text-gold" />{hh(d)} → {hh(f)} ({libelleDuree(duree)})</span>
          </div>
        </div>

        {/* Motif */}
        <div>
          <Label>Motif {demande ? '' : '(optionnel)'}</Label>
          <textarea rows={2} className={inputCls} value={motif} onChange={(e) => setMotif(e.target.value)}
            placeholder={demande ? 'Ex. : Conférence de rentrée' : 'Ex. : Cours de soutien'} />
        </div>

        {/* Matériel : recherche par nom, toujours visible */}
        <div>
          <Label>
            <span className="flex items-center gap-2">
              Matériel (optionnel)
              {totalUnites > 0 && (
                <span className="rounded-full bg-bordeaux-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {totalUnites} unité{totalUnites > 1 ? 's' : ''}
                </span>
              )}
            </span>
          </Label>

          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un matériel par nom (micro, câble, caméra…)"
              className={inputCls + ' !pl-9 !pr-9'} />
            {recherche && (
              <button type="button" onClick={() => setRecherche('')} aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700">
                <X size={14} />
              </button>
            )}
          </div>

          {choisis.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {choisis.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-bordeaux-600/30 bg-bordeaux-600/10 py-1 pl-3 pr-1.5 text-xs font-medium text-bordeaux-900">
                  {m.designation} ×{quantites[m.id]}
                  <button type="button" onClick={() => fixer(m, 0)} aria-label={`Retirer ${m.designation}`}
                    className="rounded-full p-0.5 text-bordeaux-600 hover:bg-bordeaux-600 hover:text-white">
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <p className="mt-3 text-xs text-slate-500">
            Indiquez la quantité que vous souhaitez <b>emprunter</b> pour cette réservation (maximum : le stock disponible).
          </p>
          <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
            {materiels.length === 0 && (
              <li className="rounded-xl bg-ivory px-4 py-6 text-center text-sm text-slate-500">
                Aucun matériel disponible actuellement.
              </li>
            )}
            {materiels.length > 0 && filtres.length === 0 && (
              <li className="rounded-xl bg-ivory px-4 py-6 text-center text-sm text-slate-500">
                Aucun matériel ne correspond à « {recherche} ».
              </li>
            )}
            {filtres.map((m) => {
              const q = quantites[m.id] ?? 0
              const etat = ETATS[m.etat] ?? { label: m.etat, cls: 'border-slate-200 bg-slate-100 text-slate-600' }
              return (
                <li key={m.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                    q > 0 ? 'border-bordeaux-600/40 bg-bordeaux-600/5' : 'border-slate-200 bg-white'}`}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{m.designation}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={m.quantiteDisponible <= 3 ? 'font-medium text-amber-700' : ''}>
                        {m.quantiteDisponible} disponible{m.quantiteDisponible > 1 ? 's' : ''}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${etat.cls}`}>{etat.label}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button type="button" onClick={() => fixer(m, q - 1)} disabled={q === 0} aria-label="Retirer une unité"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-gold disabled:opacity-40">
                      <Minus size={14} />
                    </button>
                    <input type="number" min={0} max={m.quantiteDisponible} value={q}
                      onChange={(e) => fixer(m, Number(e.target.value) || 0)}
                      className="h-8 w-12 rounded-lg border border-slate-200 bg-white text-center text-sm font-semibold text-slate-800 focus:border-gold focus:outline-none" />
                    <button type="button" onClick={() => fixer(m, q + 1)} disabled={q >= m.quantiteDisponible} aria-label="Ajouter une unité"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-bordeaux-600 text-white transition hover:bg-bordeaux-700 disabled:opacity-40">
                      <Plus size={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        {demande && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Votre demande restera « En attente » jusqu'à la décision de l'administration.
            Le matériel demandé sera déduit du stock à la validation.
          </p>
        )}

        <div className="flex justify-end gap-3 pt-1">
          <button type="button" onClick={onClose} className={btnGhost}>Annuler</button>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? 'Envoi…' : demande ? 'Envoyer la demande' : 'Confirmer'}
          </button>
        </div>
      </form>
    </Overlay>
  )
}