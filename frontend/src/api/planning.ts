import { getAuth } from "../lib/auth";

// ---------- Types ----------

export type Equipement = { id: number; nom: string; etat: string; description?: string | null };

export type Salle = {
  id: number; nom: string; batiment: string; etage?: string | null; capacite: number;
  type: string; etat: "DISPONIBLE" | "HORS_SERVICE" | string; description?: string | null;
  equipements: Equipement[];
};

export type Alternative = { salle: Salle; memeBatiment: boolean; placesEnPlus: number };
export type Alternatives = { salleOccupee: boolean; capaciteDemandee: number; alternatives: Alternative[] };

export type CreneauSalle = {
  salleId: number; salleNom: string; batiment: string;
  dateDebut: string; dateFin: string; mienne: boolean; demandeur: string | null;
};

export type ItemSalle = {
  id: number; dateDebut: string; dateFin: string; statut: string;
  motif: string | null; demandeur: string | null; mienne: boolean;
};

export type AgendaSalle = {
  salleId: number; salleNom: string; batiment: string; etat: string; reservations: ItemSalle[];
};

export type ReservationResp = {
  id: number; salleId: number; salleNom: string; batiment: string;
  dateDebut: string; dateFin: string;
  statut: "EN_ATTENTE" | "CONFIRMEE" | "REFUSEE" | "ANNULEE";
  motif: string | null; motifRefus: string | null;
  demandeurNom: string; demandeurEmail: string; conflit: boolean;
};

// ---------- Erreur typée (code HTTP + message du serveur) ----------

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function jeton(): string | null {
  // Utilise votre lib/auth ; si le jeton porte un autre nom, ajoutez-le dans cette liste.
  const a = getAuth() as unknown as Record<string, unknown> | null;
  const t = a?.token ?? a?.accessToken ?? a?.jwt;
  return typeof t === "string" ? t : localStorage.getItem("token");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = jeton();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(0, "Serveur injoignable");
  }
  const texte = await res.text();
  if (!res.ok) {
    let message = "";
    try { message = (JSON.parse(texte) as { message?: string }).message ?? ""; } catch { /* corps non JSON */ }
    throw new ApiError(res.status, message);
  }
  return (texte ? JSON.parse(texte) : undefined) as T;
}

// ---------- Dates locales (sans décalage UTC) ----------

const p2 = (n: number) => String(n).padStart(2, "0");
export const formatDate = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const versIso = (date: string, heure: string) => `${date}T${heure}:00`;
export const lundiDe = (d: Date) => {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
};
export const heure = (iso: string) => iso.slice(11, 16);

// ---------- Appels ----------

export const getSalles = () => request<Salle[]>("/salles");

export function getAlternatives(p: {
  salleId?: number; debut: string; dureeMinutes: number; capaciteMin?: number; equipements?: string[];
}) {
  const q = new URLSearchParams({ debut: p.debut, dureeMinutes: String(p.dureeMinutes) });
  if (p.salleId) q.set("salleId", String(p.salleId));
  if (p.capaciteMin) q.set("capaciteMin", String(p.capaciteMin));
  (p.equipements ?? []).forEach((e) => q.append("equipements", e));
  return request<Alternatives>(`/reservations/alternatives?${q}`);
}

export const getCalendrierSemaine = (lundi: Date) =>
  request<CreneauSalle[]>(`/reservations/calendrier?semaine=${formatDate(lundi)}`);

export const getAgendaSalle = (salleId: number, lundi: Date) =>
  request<AgendaSalle>(`/reservations/salle/${salleId}/agenda?semaine=${formatDate(lundi)}`);

export const reserver = (b: { salleId: number; dateDebut: string; dureeMinutes: number; motif?: string }) =>
  request<ReservationResp>("/reservations", { method: "POST", body: JSON.stringify(b) });

// ---------- Validation par l'administration ----------

export const getDemandesEnAttente = () => request<ReservationResp[]>("/reservations/en-attente");

export const validerDemande = (id: number) =>
  request<ReservationResp>(`/reservations/${id}/valider`, { method: "POST" });

export const refuserDemande = (id: number, motif: string) =>
  request<ReservationResp>(`/reservations/${id}/refuser`, { method: "POST", body: JSON.stringify({ motif }) });