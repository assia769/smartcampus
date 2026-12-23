import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import Navbar from '../components/Navbar'
import { ErrorBox } from '../components/ui'
import { feedbackApi, type FeedbackListe } from '../lib/feedback'
import { roleLabels } from '../lib/auth'
import { fmt } from '../lib/reservations'

function Etoiles({ note, taille = 16 }: { note: number; taille?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={taille} className={n <= Math.round(note) ? 'fill-gold text-gold' : 'text-slate-300'} />
      ))}
    </span>
  )
}

export default function AdminFeedbacksPage() {
  const [data, setData] = useState<FeedbackListe | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    feedbackApi.liste().then(setData).catch((e) => setError((e as Error).message))
  }, [])

  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />

      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-bordeaux-900">Feedbacks</h1>
            <div className="mt-2 h-0.5 w-16 bg-gold" />
            <p className="mt-3 text-sm text-slate-600">Les avis envoyés par les utilisateurs de SmartCampus.</p>
          </div>

          <ErrorBox message={error} />

          {data && (
            <>
              <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-[220px_1fr]">
                <div className="text-center md:border-r md:border-slate-100 md:pr-6">
                  <p className="font-display text-5xl font-bold text-bordeaux-900">
                    {data.total === 0 ? '–' : data.moyenne.toFixed(1)}
                  </p>
                  <div className="mt-2 flex justify-center"><Etoiles note={data.moyenne} taille={20} /></div>
                  <p className="mt-2 text-sm text-slate-500">
                    Moyenne sur {data.total} avis
                  </p>
                </div>
                <ul className="space-y-2 self-center">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const count = data.repartition[n - 1] ?? 0
                    const pct = data.total > 0 ? Math.round((count / data.total) * 100) : 0
                    return (
                      <li key={n} className="flex items-center gap-3 text-sm">
                        <span className="w-10 text-slate-600">{n} ★</span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-8 text-right text-slate-500">{count}</span>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead className="bg-bordeaux-900 text-ivory">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Auteur</th>
                      <th className="px-5 py-3 font-semibold">Note</th>
                      <th className="px-5 py-3 font-semibold">Commentaire</th>
                      <th className="px-5 py-3 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-slate-500">Aucun feedback pour le moment.</td>
                      </tr>
                    )}
                    {data.items.map((f) => (
                      <tr key={f.id} className="border-t border-slate-100 align-top hover:bg-ivory/60">
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-800">{f.auteurNom}</p>
                          <p className="text-xs text-slate-500">
                            {f.auteurEmail} · {roleLabels[f.auteurRole] ?? f.auteurRole}
                          </p>
                        </td>
                        <td className="px-5 py-3"><Etoiles note={f.note} /></td>
                        <td className="max-w-md px-5 py-3 text-slate-700">
                          {f.commentaire ?? <span className="text-slate-400">—</span>}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-500">{fmt(f.dateCreation)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}