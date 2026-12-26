import { api } from './api'

export type TypeIncident =
  | 'MATERIEL' | 'ELECTRICITE' | 'INFORMATIQUE' | 'MOBILIER'
  | 'PLOMBERIE' | 'PROPRETE' | 'SECURITE' | 'AUTRE'
export type StatutIncident = 'OUVERT' | 'EN_COURS' | 'RESOLU'

export const TYPES_INCIDENT: Record<TypeIncident, string> = {
  MATERIEL: 'Matériel', ELECTRICITE: 'Électricité', INFORMATIQUE: 'Informatique', MOBILIER: 'Mobilier',
  PLOMBERIE: 'Plomberie', PROPRETE: 'Propreté', SECURITE: 'Sécurité', AUTRE: 'Autre',
}

export const STATUTS_INCIDENT: Record<StatutIncident, { label: string; cls: string }> = {
  OUVERT: { label: 'Ouvert', cls: 'bg-red-50 text-red-700 border-red-200' },
  EN_COURS: { label: 'En cours', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  RESOLU: { label: 'Résolu', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export type Incident = {
  id: number
  salleId: number
  salleNom: string
  batiment: string
  etatSalle: 'DISPONIBLE' | 'HORS_SERVICE'
  type: TypeIncident
  description: string
  statut: StatutIncident
  declarantNom: string
  declarantEmail: string
  traiteParNom: string | null
  dateCreation: string
  dateResolution: string | null
}

export type Evenement = { statut: StatutIncident; auteur: string; date: string; commentaire: string | null }

export type FiltresIncident = { salleId: string; type: string; statut: string; du: string; au: string }

export const incidentsApi = {
  declarer: (d: { salleId: number; type: TypeIncident; description: string }) =>
    api<Incident>('/api/incidents', { method: 'POST', body: JSON.stringify(d) }),
  lister: (f: FiltresIncident) => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
    return api<Incident[]>(`/api/incidents?${p}`)
  },
  detail: (id: number) => api<{ incident: Incident; historique: Evenement[] }>(`/api/incidents/${id}`),
  changerStatut: (id: number, statut: StatutIncident) =>
    api<Incident>(`/api/incidents/${id}/statut`, { method: 'PUT', body: JSON.stringify({ statut }) }),
  horsService: (id: number) =>
    api<{ incident: Incident; reservationsAVenir: number }>(`/api/incidents/${id}/hors-service`, { method: 'POST' }),
}
