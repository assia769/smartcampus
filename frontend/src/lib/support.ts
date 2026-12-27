import { API_URL, getAuth } from './auth'

export type ContactSupport = { nomTechnicien: string; telephone: string }

/**
 * Contact du technicien. Cet appel doit marcher AVANT la connexion (page de connexion) :
 * on n'utilise donc pas le helper api(), qui déconnecte et recharge la page sur une réponse 401.
 * Le jeton n'est envoyé que s'il existe.
 */
export const supportApi = {
  async contact(): Promise<ContactSupport> {
    const token = getAuth()?.token
    let res: Response
    try {
      res = await fetch(`${API_URL}/api/support`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
    } catch {
      throw new Error('Serveur injoignable. Vérifiez votre connexion puis réessayez.')
    }
    if (res.status === 404) throw new Error("Aucun technicien n'est configuré pour le moment.")
    if (!res.ok) throw new Error('Les coordonnées sont momentanément indisponibles.')
    return res.json()
  },
}