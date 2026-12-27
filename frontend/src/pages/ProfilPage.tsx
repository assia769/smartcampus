import { useEffect, useState } from 'react'
import Navbar from '../components/Navbar'
import { getAuth, roleLabels, setAuth } from '../lib/auth'
import { profilApi, type Profil } from '../lib/profil'
import { useNavigate } from 'react-router-dom'


const input =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-bordeaux-600 focus:outline-none'
const bouton =
  'rounded-lg bg-bordeaux-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-bordeaux-700 disabled:opacity-50'

const message = (e: unknown) => (e instanceof Error ? e.message : 'Une erreur est survenue.')

export default function ProfilPage() {
  const [profil, setProfil] = useState<Profil | null>(null)
  const [nom, setNom] = useState('')
  const [tel, setTel] = useState('')
  const [infoOk, setInfoOk] = useState('')
  const [infoErr, setInfoErr] = useState('')

  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirm, setConfirm] = useState('')
  const [mdpOk, setMdpOk] = useState('')
  const [mdpErr, setMdpErr] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    profilApi
      .consulter()
      .then((p) => {
        setProfil(p)
        setNom(p.nom)
        setTel(p.telephone ?? '')
      })
      .catch((e) => setInfoErr(message(e)))
  }, [])

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    setInfoOk('')
    setInfoErr('')
    try {
            const p = await profilApi.modifier({ nom, telephone: tel })
      setProfil(p)
            const a = getAuth()
      if (a) setAuth({ ...a, nom: p.nom })
      setInfoOk('Profil mis à jour.')
      setTimeout(() => navigate('/dashboard'), 1200)
    } catch (err) {
      setInfoErr(message(err))
    }
  }

  const changerMdp = async (e: React.FormEvent) => {
    e.preventDefault()
    setMdpOk('')
    setMdpErr('')
    if (nouveau !== confirm) {
      setMdpErr('La confirmation ne correspond pas au nouveau mot de passe.')
      return
    }
    setEnvoi(true)
    try {
      const r = await profilApi.changerMotDePasse({ motDePasseActuel: actuel, nouveauMotDePasse: nouveau })
      setMdpOk(r.message)
      setActuel('')
      setNouveau('')
      setConfirm('')
      setTimeout(() => navigate('/dashboard'), 1500)
    } catch (err) {
      setMdpErr(message(err))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">Mon profil</h1>

        <form onSubmit={enregistrer} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Informations personnelles</h2>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Adresse e-mail</label>
            <input className={`${input} bg-slate-50`} value={profil?.email ?? ''} disabled />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Rôle</label>
            <input
              className={`${input} bg-slate-50`}
              value={profil ? roleLabels[profil.role] ?? profil.role : ''}
              disabled
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Nom</label>
            <input className={input} value={nom} onChange={(e) => setNom(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Téléphone</label>
            <input className={input} value={tel} maxLength={20} onChange={(e) => setTel(e.target.value)} />
          </div>
          {infoErr && <p className="text-sm text-red-600">{infoErr}</p>}
          {infoOk && <p className="text-sm text-emerald-600">{infoOk}</p>}
          <button className={bouton}>Enregistrer</button>
        </form>

        <form onSubmit={changerMdp} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Changer le mot de passe</h2>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Mot de passe actuel</label>
            <input type="password" className={input} value={actuel} onChange={(e) => setActuel(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Nouveau mot de passe (8 caractères minimum)</label>
            <input type="password" className={input} value={nouveau} onChange={(e) => setNouveau(e.target.value)} minLength={8} required />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Confirmer le nouveau mot de passe</label>
            <input type="password" className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </div>
          {mdpErr && <p className="text-sm text-red-600">{mdpErr}</p>}
          {mdpOk && <p className="text-sm text-emerald-600">{mdpOk}</p>}
          <button className={bouton} disabled={envoi}>Modifier le mot de passe</button>
        </form>
      </main>
    </>
  )
}