import { useState } from 'react'
import type { FormEvent } from 'react'
import { MessageSquareHeart, Star } from 'lucide-react'
import Navbar from '../components/Navbar'
import PopupMessage from '../components/PopupMessage'
import { btnPrimary, ErrorBox, inputCls, Label } from '../components/ui'
import { feedbackApi } from '../lib/feedback'

const LIBELLES = ['', 'Très insatisfait', 'Insatisfait', 'Correct', 'Satisfait', 'Très satisfait']
const MAX_COMMENTAIRE = 2000

function Etoiles({ valeur, onChange }: { valeur: number; onChange: (n: number) => void }) {
  const [survol, setSurvol] = useState(0)
  const actif = survol || valeur
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Note de 1 à 5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={valeur === n}
          aria-label={`${n} sur 5`}
          onMouseEnter={() => setSurvol(n)}
          onMouseLeave={() => setSurvol(0)}
          onClick={() => onChange(n)}
          className="rounded-md p-1 transition hover:scale-110"
        >
          <Star size={34} className={n <= actif ? 'fill-gold text-gold' : 'text-slate-300'} />
        </button>
      ))}
    </div>
  )
}

export default function FeedbackPage() {
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [envoye, setEnvoye] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (note < 1) return setError('Choisissez une note de 1 à 5')
    setBusy(true)
    try {
      await feedbackApi.envoyer({ note, commentaire })
      setEnvoye(true)
      setNote(0)
      setCommentaire('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />

      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-2xl">
          <h1 className="font-display text-3xl font-bold text-bordeaux-900">Votre avis</h1>
          <div className="mt-2 h-0.5 w-16 bg-gold" />
          <p className="mt-3 text-sm text-slate-600">
            Aidez-nous à améliorer SmartCampus : donnez une note et laissez un commentaire.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <Label>Note</Label>
              <Etoiles valeur={note} onChange={setNote} />
              <p className="mt-1 h-5 text-sm font-medium text-bordeaux-600">{LIBELLES[note]}</p>
            </div>

            <div>
              <Label>Commentaire <span className="text-slate-400">(facultatif)</span></Label>
              <textarea
                rows={5}
                maxLength={MAX_COMMENTAIRE}
                className={inputCls}
                value={commentaire}
                placeholder="Ce qui vous a plu, ce qui peut être amélioré…"
                onChange={(e) => setCommentaire(e.target.value)}
              />
              <p className="mt-1 text-right text-xs text-slate-400">{commentaire.length} / {MAX_COMMENTAIRE}</p>
            </div>

            <ErrorBox message={error} />

            <button type="submit" disabled={busy} className={btnPrimary + ' flex w-full items-center justify-center gap-2'}>
              <MessageSquareHeart size={18} /> {busy ? 'Envoi…' : 'Envoyer mon avis'}
            </button>
          </form>
        </div>
      </div>

      {envoye && (
        <PopupMessage
          type="succes"
          titre="Merci pour votre avis"
          message="Votre feedback a bien été enregistré. L'administration pourra le consulter."
          onClose={() => setEnvoye(false)}
        />
      )}
    </div>
  )
}