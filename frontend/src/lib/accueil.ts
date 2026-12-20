import { API_URL, getAuth } from './auth'

/** Données du stock utilisées par les tableaux de bord (superviseur et admin). */
export type ArticleStock = {
  id: number
  designation: string
  quantiteTotale: number
  quantiteDisponible: number
  etat: string
}

/** Même seuil que la page Stock : « moins de 5 disponibles ». */
export const SEUIL_STOCK_FAIBLE = 5

export async function chargerStock(): Promise<ArticleStock[]> {
  const token = getAuth()?.token
  const res = await fetch(`${API_URL}/api/stock?q=`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) throw new Error('Stock indisponible')
  return res.json()
}