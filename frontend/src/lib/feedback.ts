import { api } from './api'

export type FeedbackInput = { note: number; commentaire: string }

export type Feedback = {
  id: number
  note: number
  commentaire: string | null
  dateCreation: string
  auteurNom: string
  auteurEmail: string
  auteurRole: string
}

/** repartition[0] = nombre de « 1 », ..., repartition[4] = nombre de « 5 ». */
export type FeedbackListe = {
  moyenne: number
  total: number
  repartition: number[]
  items: Feedback[]
}

export const feedbackApi = {
  envoyer: (d: FeedbackInput) => api<Feedback>('/api/feedbacks', { method: 'POST', body: JSON.stringify(d) }),
  liste: () => api<FeedbackListe>('/api/feedbacks'),
}