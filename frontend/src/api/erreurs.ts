import { ApiError } from "./planning";

export type Explication = { titre: string; message: string; conseil?: string };

/**
 * Transforme une erreur en explication lisible pour le popup.
 * Fonctionne avec ApiError (code HTTP connu) et avec une simple Error (message seul),
 * comme celles levées par lib/reservations et lib/salles.
 */
export function expliquer(err: unknown): Explication {
  const status = err instanceof ApiError ? err.status : -1;
  const brut = err instanceof Error ? err.message : "";
  const m = brut.toLowerCase();

  if (status === 0 || m.includes("failed to fetch") || m.includes("networkerror")) {
    return { titre: "Serveur injoignable", message: "SmartCampus n'arrive pas à contacter le serveur.",
      conseil: "Vérifiez votre connexion puis réessayez dans un instant." };
  }
  if (status === 401) {
    return { titre: "Session expirée", message: "Votre session n'est plus valide.", conseil: "Reconnectez-vous pour continuer." };
  }
  if (status === 403) {
    return { titre: "Accès refusé", message: "Votre rôle ne permet pas cette action.",
      conseil: "Contactez l'administration si vous pensez que c'est une erreur." };
  }
  if (m.includes("futur")) {
    return { titre: "Ce créneau est déjà passé", message: "La date ou l'heure choisie est déjà passée.",
      conseil: "Choisissez un début dans le futur, par exemple demain à 10:00." };
  }
  if (m.includes("08:00")) {
    return { titre: "Hors des horaires de réservation", message: "Les réservations sont possibles de 08:00 à 20:00, le même jour.",
      conseil: "Avancez l'heure de début ou raccourcissez la durée." };
  }
  if (m.includes("durée")) {
    return { titre: "Durée non autorisée", message: brut, conseil: "Choisissez une durée dans la liste proposée." };
  }
  if (m.includes("refus") && m.includes("motif")) {
    return { titre: "Motif du refus obligatoire", message: "Expliquez pourquoi la demande est refusée.",
      conseil: "Le demandeur verra ce motif dans ses réservations." };
  }
  if (m.includes("motif")) {
    return { titre: "Motif obligatoire", message: "Un amphithéâtre nécessite un motif (cours, conférence, événement…).",
      conseil: "Renseignez le champ « Motif » : votre demande sera ensuite examinée par l'administration." };
  }
  if (m.includes("déjà réservé")) {
    return { titre: "Créneau déjà réservé", message: "Cette salle vient d'être réservée sur ce créneau.",
      conseil: "La liste est actualisée : choisissez une salle libre ou une autre heure." };
  }
  if (m.includes("hors service")) {
    return { titre: "Salle hors service", message: "Cette salle est actuellement indisponible.", conseil: "Choisissez une autre salle." };
  }
  if (m.includes("déjà été traitée")) {
    return { titre: "Demande déjà traitée", message: "Un autre administrateur a déjà décidé de cette demande.",
      conseil: "La liste va être actualisée." };
  }
  if (m.includes("conflit")) {
    return { titre: "Conflit de réservation", message: "Une réservation confirmée occupe déjà ce créneau.",
      conseil: "Refusez cette demande en indiquant le motif." };
  }
  if (m.includes("passée")) {
    return { titre: "Demande expirée", message: "La date de cette demande est déjà passée.", conseil: "Vous pouvez la refuser avec un motif." };
  }
  if (status >= 500) {
    return { titre: "Erreur du serveur", message: "Une erreur inattendue s'est produite de notre côté.",
      conseil: "Réessayez dans un instant. Si le problème continue, prévenez l'équipe." };
  }
  return { titre: "Action impossible", message: brut || "Une erreur est survenue.", conseil: "Vérifiez votre saisie puis réessayez." };
}

/** Contrôle côté navigateur : prévient l'utilisateur avant tout appel au serveur. */
export function controleCreneau(date: string, heure: string, dureeMinutes: number): Explication | null {
  const d = new Date(`${date}T${heure}:00`);
  if (!date || !heure || Number.isNaN(d.getTime())) {
    return { titre: "Date et heure requises", message: "Choisissez la date et l'heure de début de votre réservation." };
  }
  if (d.getTime() <= Date.now()) {
    const quand = d.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    return { titre: "Ce créneau est déjà passé", message: `Le ${quand} est déjà passé.`,
      conseil: "Choisissez une date et une heure dans le futur, par exemple demain à 10:00." };
  }
  const debutMin = d.getHours() * 60 + d.getMinutes();
  if (debutMin < 8 * 60 || debutMin + dureeMinutes > 20 * 60) {
    return { titre: "Hors des horaires de réservation", message: "Les réservations sont possibles de 08:00 à 20:00, le même jour.",
      conseil: "Avancez l'heure de début ou raccourcissez la durée pour finir avant 20:00." };
  }
  return null;
}