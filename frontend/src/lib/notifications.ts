import { API_URL, getAuth } from './auth'

export type Notif = {
  id: number
  type: 'CONFIRMATION' | 'RAPPEL' | 'ANNULATION' | 'DEMANDE_AMPHI'
  sujet: string
  message: string
  dateCreation: string
  lue: boolean
  reservationId: number
}

/** Envoi en échec (vue administrateur). « definitif » : plus aucune tentative automatique. */
export type Echec = {
  id: number
  type: Notif['type']
  sujet: string
  destinataire: string
  tentatives: number
  derniereErreur: string | null
  dateDernierEssai: string | null
  definitif: boolean
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuth()?.token
  const res = await fetch(`${API_URL}/api/notifications${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message ?? 'Une erreur est survenue')
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const notificationsApi = {
  lister: () => request<Notif[]>(''),
  nonLues: () => request<{ count: number }>('/non-lues'),
  marquerLue: (id: number) => request<void>(`/${id}/lue`, { method: 'POST' }),
  toutMarquerLu: () => request<void>('/lues', { method: 'POST' }),
  echecs: () => request<Echec[]>('/echecs'),
  renvoyer: (id: number) => request<void>(`/${id}/renvoyer`, { method: 'POST' }),
}