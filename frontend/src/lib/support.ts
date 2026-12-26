import { api } from './api'

export type ContactSupport = { nomTechnicien: string; telephone: string }

export const supportApi = {
  contact: () => api<ContactSupport>('/api/support'),
}