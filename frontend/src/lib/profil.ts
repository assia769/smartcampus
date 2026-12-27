import { api } from './api'

export type Profil = {
  id: number
  nom: string
  email: string
  telephone: string | null
  role: string
}

export const profilApi = {
  consulter: () => api<Profil>('/api/profil'),
  modifier: (d: { nom: string; telephone: string }) =>
    api<Profil>('/api/profil', { method: 'PUT', body: JSON.stringify(d) }),
  changerMotDePasse: (d: { motDePasseActuel: string; nouveauMotDePasse: string }) =>
    api<{ message: string }>('/api/profil/mot-de-passe', { method: 'PUT', body: JSON.stringify(d) }),
}