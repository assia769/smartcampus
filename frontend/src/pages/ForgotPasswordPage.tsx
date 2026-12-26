import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react'
import AuthCard from '../components/AuthCard'
import Field from '../components/Field'
import { API_URL } from '../lib/auth'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)
    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setInfo(data.message)
    } catch {
      setError('Serveur injoignable')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard title="MOT DE PASSE OUBLIÉ">
      <p className="mt-4 text-center text-sm text-slate-600">
        Saisissez votre adresse e-mail institutionnelle pour recevoir un lien de réinitialisation.
      </p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <Field
          id="email"
          label="Adresse e-mail institutionnelle"
          icon={Mail}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            <AlertCircle size={16} /> {error}
          </div>
        )}
        {info && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-700">
            <CheckCircle2 size={16} /> {info}
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-bordeaux-600 to-bordeaux-700 px-6 py-3.5 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? <><Loader2 size={18} className="animate-spin" /> Envoi…</> : 'Envoyer le lien'}
        </button>
      </form>
      <Link to="/login" className="mt-6 flex items-center justify-center gap-1 text-sm font-medium text-slate-600 hover:text-bordeaux-600">
        <ArrowLeft size={14} /> Retour à la connexion
      </Link>
    </AuthCard>
  )
}