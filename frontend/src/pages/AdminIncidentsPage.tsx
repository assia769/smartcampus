import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { Overlay, ErrorBox, Label, inputCls, btnGhost, btnDanger } from '../components/ui'
import { sallesApi, type Salle } from '../lib/salles'
import { fmt } from '../lib/reservations'
import {
  incidentsApi, TYPES_INCIDENT, STATUTS_INCIDENT,
  type Incident, type Evenement, type FiltresIncident,
} from '../lib/incidents'

const VIDE: FiltresIncident = { salleId: '', type: '', statut: '', du: '', au: '' }

export default function AdminIncidentsPage() {
  const [filtres, setFiltres] = useState(VIDE)
  const [items, setItems] = useState<Incident[]>([])
  const [salles, setSalles] = useState<Salle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [detail, setDetail] = useState<{ incident: Incident; historique: Evenement[] } | null>(null)
  const [aConfirmer, setAConfirmer] = useState<Incident | null>(null)
  const [busy, setBusy] = useState(false)

  const charger = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await incidentsApi.lister(filtres))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [filtres])

  useEffect(() => { charger() }, [charger])
  useEffect(() => { sallesApi.lister().then(setSalles).catch(() => setSalles([])) }, [])

  const set = (k: keyof FiltresIncident) => (e: { target: { value: string } }) =>
    setFiltres((f) => ({ ...f, [k]: e.target.value }))

  async function agir(action: () => Promise<string>) {
    setBusy(true)
    setInfo('')
    try {
      const message = await action()
      await charger()
      setInfo(message)
    } catch (e) {
      await charger()
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setAConfirmer(null)
    }
  }

  const avancer = (i: Incident) => agir(async () => {
    await incidentsApi.changerStatut(i.id, i.statut === 'OUVERT' ? 'EN_COURS' : 'RESOLU')
    if (i.statut === 'EN_COURS' && i.etatSalle === 'HORS_SERVICE')
      return `Incident résolu. ${i.salleNom} reste hors service : remettez-la disponible depuis la page Salles.`
    return 'Statut mis à jour.'
  })

  const mettreHorsService = (i: Incident) => agir(async () => {
    const r = await incidentsApi.horsService(i.id)
    return `${i.salleNom} est hors service.` + (r.reservationsAVenir > 0
      ? ` ${r.reservationsAVenir} réservation(s) en cours ou à venir à traiter dans la page Réservations.`
      : '')
  })

  async function ouvrirDetail(id: number) {
    try {
      setDetail(await incidentsApi.detail(id))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="mx-auto max-w-6xl p-6 md:p-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-bordeaux-900">Incidents</h1>
            <div className="mt-2 h-0.5 w-16 bg-gold" />
          </div>
          <Link to="/incidents/signaler" className={btnGhost}>Signaler un problème</Link>
        </div>

        <div className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <Label>Salle</Label>
            <select className={inputCls} value={filtres.salleId} onChange={set('salleId')}>
              <option value="">Toutes</option>
              {salles.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </div>
          <div>
            <Label>Type</Label>
            <select className={inputCls} value={filtres.type} onChange={set('type')}>
              <option value="">Tous</option>
              {Object.entries(TYPES_INCIDENT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <Label>Statut</Label>
            <select className={inputCls} value={filtres.statut} onChange={set('statut')}>
              <option value="">Tous</option>
              {Object.entries(STATUTS_INCIDENT).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <Label>Du</Label>
            <input type="date" className={inputCls} value={filtres.du} onChange={set('du')} />
          </div>
          <div>
            <Label>Au</Label>
            <input type="date" className={inputCls} value={filtres.au} onChange={set('au')} />
          </div>
          <button onClick={() => setFiltres(VIDE)} className={btnGhost + ' self-end'}>Réinitialiser</button>
        </div>

        {info && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{info}</div>}
        <div className="mt-4"><ErrorBox message={error} /></div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-bordeaux-900 text-ivory">
              <tr>
                {['Salle', 'Problème', 'Déclaré par', 'Date', 'Statut', 'Actions'].map((t) => (
                  <th key={t} className="px-4 py-3 font-semibold">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!error && items.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {loading ? 'Chargement…' : 'Aucun incident pour ces critères.'}
                </td></tr>
              )}
              {items.map((i) => (
                <tr key={i.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{i.salleNom}</p>
                    <p className="text-xs text-slate-500">Bâtiment {i.batiment}</p>
                    {i.etatSalle === 'HORS_SERVICE' && <p className="text-xs font-semibold text-red-600">Hors service</p>}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="font-medium text-slate-800">{TYPES_INCIDENT[i.type] ?? i.type}</p>
                    <p className="line-clamp-2 text-slate-600">{i.description}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{i.declarantNom}</td>
                  <td className="px-4 py-3 text-slate-600">{fmt(i.dateCreation)}</td>
                  <td className="px-4 py-3">
                    <span className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${STATUTS_INCIDENT[i.statut].cls}`}>
                      {STATUTS_INCIDENT[i.statut].label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1.5 text-xs font-semibold">
                      <button onClick={() => ouvrirDetail(i.id)} className="text-slate-600 underline">Détails</button>
                      {i.statut !== 'RESOLU' && (
                        <button onClick={() => avancer(i)} disabled={busy} className="text-bordeaux-600 underline">
                          {i.statut === 'OUVERT' ? 'Prendre en charge' : 'Résoudre'}
                        </button>
                      )}
                      {i.statut !== 'RESOLU' && i.etatSalle !== 'HORS_SERVICE' && (
                        <button onClick={() => setAConfirmer(i)} disabled={busy} className="text-red-600 underline">
                          Mettre hors service
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <Overlay title={`Incident à ${detail.incident.salleNom}`} onClose={() => setDetail(null)}>
          <div className="space-y-4 text-sm text-slate-700">
            <p className="whitespace-pre-wrap rounded-xl bg-ivory p-4">{detail.incident.description}</p>
            <p><b>Déclaré par :</b> {detail.incident.declarantNom} ({detail.incident.declarantEmail})</p>
            <p><b>Responsable :</b> {detail.incident.traiteParNom ?? 'pas encore pris en charge'}</p>
            {detail.incident.dateResolution && <p><b>Résolu le :</b> {fmt(detail.incident.dateResolution)}</p>}
            <div>
              <p className="font-semibold">Historique</p>
              <ul className="mt-2 space-y-2 border-l-2 border-gold pl-3">
                {detail.historique.map((h, k) => (
                  <li key={k}>
                    <p className="font-medium">{h.commentaire ?? STATUTS_INCIDENT[h.statut].label}</p>
                    <p className="text-xs text-slate-500">{fmt(h.date)} par {h.auteur}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Overlay>
      )}

      {aConfirmer && (
        <Overlay title="Mettre la salle hors service" onClose={() => setAConfirmer(null)}>
          <p className="text-sm text-slate-600">
            <b>{aConfirmer.salleNom}</b> ne sera plus réservable. Les réservations existantes ne sont pas annulées automatiquement.
          </p>
          <div className="mt-4 flex justify-end gap-3">
            <button onClick={() => setAConfirmer(null)} className={btnGhost}>Annuler</button>
            <button onClick={() => mettreHorsService(aConfirmer)} disabled={busy} className={btnDanger}>
              Mettre hors service
            </button>
          </div>
        </Overlay>
      )}
    </div>
  )
}
