import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react'
import AuthCard from '../components/AuthCard'
import Field from '../components/Field'
import { API_URL } from '../lib/auth'

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [pwd, setPwd] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (pwd.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (pwd !== confirm) return setError('Les deux mots de passe ne correspondent pas.')
    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, motDePasse: pwd }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.message ?? 'Erreur serveur')
      setDone(true)
      setTimeout(() => navigate('/login', { replace: true }), 2500)
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Serveur injoignable')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard title="NOUVEAU MOT DE PASSE">
      {!token ? (
        <p className="mt-6 text-center text-sm text-red-700">Lien invalide : le jeton est manquant.</p>
      ) : done ? (
        <div role="status" className="mt-6 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-700">
          <CheckCircle2 size={16} /> Mot de passe modifié. Redirection vers la connexion…
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <Field id="pwd" label="Nouveau mot de passe" icon={Lock} type="password" minLength={8} required
            autoComplete="new-password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          <Field id="confirm" label="Confirmer le mot de passe" icon={Lock} type="password" minLength={8} required
            autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              <AlertCircle size={16} /> {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-bordeaux-600 to-bordeaux-700 px-6 py-3.5 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? <><Loader2 size={18} className="animate-spin" /> Enregistrement…</> : 'Changer le mot de passe'}
          </button>
        </form>
      )}
      <Link to="/login" className="mt-6 flex items-center justify-center gap-1 text-sm font-medium text-slate-600 hover:text-bordeaux-600">
        <ArrowLeft size={14} /> Retour à la connexion
      </Link>
    </AuthCard>
  )
}