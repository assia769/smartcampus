import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { ErrorBox, Label, inputCls, btnPrimary } from '../components/ui'
import { sallesApi, type Salle } from '../lib/salles'
import { incidentsApi, TYPES_INCIDENT, type TypeIncident } from '../lib/incidents'

export default function SignalerIncidentPage() {
  const [params] = useSearchParams()
  const [salles, setSalles] = useState<Salle[]>([])
  const [salleId, setSalleId] = useState(params.get('salle') ?? '')
  const [type, setType] = useState<TypeIncident | ''>('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    sallesApi.lister().then(setSalles).catch((e: Error) => setError(e.message))
  }, [])

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setSuccess('')
    if (!salleId || !type || !description.trim())
      return setError('La salle, le type et la description sont obligatoires.')
    setBusy(true)
    try {
      const i = await incidentsApi.declarer({ salleId: Number(salleId), type, description: description.trim() })
      setSuccess(`Incident envoyé pour ${i.salleNom}. L’administration va le traiter.`)
      setError('')
      setType('')
      setDescription('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="mx-auto max-w-xl p-6 md:p-10">
        <h1 className="font-display text-3xl font-bold text-bordeaux-900">Signaler un problème</h1>
        <div className="mt-2 h-0.5 w-16 bg-gold" />

        <form onSubmit={envoyer} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <Label>Salle concernée</Label>
            <select className={inputCls} value={salleId} onChange={(e) => setSalleId(e.target.value)}>
              <option value="">Choisir une salle</option>
              {salles.map((s) => (
                <option key={s.id} value={s.id}>{s.nom}, bâtiment {s.batiment}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Type de problème</Label>
            <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as TypeIncident)}>
              <option value="">Choisir un type</option>
              {Object.entries(TYPES_INCIDENT).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </div>
          <div>
            <Label>Description</Label>
            <textarea rows={4} maxLength={2000} className={inputCls} value={description}
              placeholder="Que se passe-t-il, et où dans la salle ?"
              onChange={(e) => setDescription(e.target.value)} />
          </div>
          <ErrorBox message={error} />
          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>
          )}
          <button type="submit" disabled={busy} className={btnPrimary + ' w-full'}>
            {busy ? 'Envoi…' : 'Envoyer le signalement'}
          </button>
        </form>
      </div>
    </div>
  )
}
