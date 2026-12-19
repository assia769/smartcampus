import { useEffect, useMemo, useState } from "react";
import { Building2, Users } from "lucide-react";
import {
  ApiError, formatDate, getAlternatives, getSalles, heure, reserver, versIso,
  type Alternatives, type Salle,
} from "../api/planning";
import { expliquer, type Explication } from "../api/erreurs";
import CalendrierSemaine from "./CalendrierSemaine";
import HistoriqueSalleModal from "./HistoriqueSalleModal";
import PopupMessage from "./PopupMessage";

const DUREES = [30, 60, 90, 120, 150, 180, 240];
const libelleDuree = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`);

type Popup = Explication & { type: "erreur" | "info" | "succes" };

/** Contrôle côté navigateur : l'utilisateur est prévenu avant tout appel au serveur. */
function controleCreneau(date: string, debut: string, duree: number): Popup | null {
  if (!date || !debut) {
    return { type: "erreur", titre: "Date et heure requises", message: "Choisissez la date et l'heure de début de votre réservation." };
  }
  const d = new Date(`${date}T${debut}:00`);
  if (d.getTime() <= Date.now()) {
    const quand = d.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    return {
      type: "erreur", titre: "Ce créneau est déjà passé",
      message: `Le ${quand} est déjà passé.`,
      conseil: "Choisissez une date et une heure dans le futur, par exemple demain à 10:00.",
    };
  }
  const debutMin = d.getHours() * 60 + d.getMinutes();
  if (debutMin < 8 * 60 || debutMin + duree > 20 * 60) {
    return {
      type: "erreur", titre: "Hors des horaires de réservation",
      message: "Les réservations sont possibles de 08:00 à 20:00, le même jour.",
      conseil: "Avancez l'heure de début ou raccourcissez la durée pour finir avant 20:00.",
    };
  }
  return null;
}

export default function AlternativesPage() {
  const demain = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return formatDate(d); }, []);

  const [salles, setSalles] = useState<Salle[]>([]);
  const [salleId, setSalleId] = useState<number | "">("");
  const [date, setDate] = useState(demain);
  const [debut, setDebut] = useState("10:00");
  const [duree, setDuree] = useState(120);
  const [capacite, setCapacite] = useState("");
  const [equipements, setEquipements] = useState<string[]>([]);
  const [motif, setMotif] = useState("");

  const [resultat, setResultat] = useState<Alternatives | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [chargement, setChargement] = useState(false);
  const [salleOuverte, setSalleOuverte] = useState<number | null>(null);
  const [rafraichir, setRafraichir] = useState(0);

  useEffect(() => {
    getSalles().then(setSalles).catch((e: unknown) => setPopup({ type: "erreur", ...expliquer(e) }));
  }, []);

  const tousEquipements = useMemo(
    () => [...new Set(salles.flatMap((s) => s.equipements.map((e) => e.nom)))].sort((a, b) => a.localeCompare(b)),
    [salles],
  );

  const bascule = (nom: string) =>
    setEquipements((l) => (l.includes(nom) ? l.filter((x) => x !== nom) : [...l, nom]));

  async function verifier() {
    const probleme = controleCreneau(date, debut, duree);
    if (probleme) { setPopup(probleme); return; }
    setResultat(null); setChargement(true);
    try {
      setResultat(await getAlternatives({
        salleId: salleId === "" ? undefined : salleId,
        debut: versIso(date, debut),
        dureeMinutes: duree,
        capaciteMin: capacite ? Number(capacite) : undefined,
        equipements,
      }));
    } catch (e) {
      setPopup({ type: "erreur", ...expliquer(e) });
    } finally {
      setChargement(false);
    }
  }

  async function choisir(id: number) {
    const probleme = controleCreneau(date, debut, duree);
    if (probleme) { setPopup(probleme); return; }
    try {
      const r = await reserver({ salleId: id, dateDebut: versIso(date, debut), dureeMinutes: duree, motif: motif || undefined });
      const jour = new Date(r.dateDebut).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      const detail = `${r.salleNom} (bâtiment ${r.batiment}), ${jour}, de ${heure(r.dateDebut)} à ${heure(r.dateFin)}.`;
      if (r.statut === "EN_ATTENTE") {
        setPopup({
          type: "info", titre: "Demande envoyée à l'administration",
          message: `${detail} Cet espace nécessite la validation d'un administrateur.`,
          conseil: "Vous verrez la décision (validée ou refusée, avec le motif) dans « Mes réservations ».",
        });
      } else {
        setPopup({ type: "succes", titre: "Réservation confirmée", message: detail, conseil: "Vous pouvez l'annuler gratuitement jusqu'à 1 heure avant le début." });
      }
      setResultat(null);
      setRafraichir((n) => n + 1);
    } catch (e) {
      setPopup({ type: "erreur", ...expliquer(e) });
      if (e instanceof ApiError && e.status === 409) void verifier(); // affiche aussitôt les alternatives
    }
  }

  const champ = "w-full rounded border border-slate-300 px-2 py-1.5 text-sm";

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h1 className="text-lg font-semibold text-[#0F2A5C]">Réserver une salle</h1>
        <p className="text-sm text-slate-500">Choisissez le créneau : si la salle est prise, nous proposons des salles libres équivalentes.</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">Salle souhaitée
            <select className={champ} value={salleId} onChange={(e) => setSalleId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Aucune (chercher toutes les salles libres)</option>
              {salles.map((s) => <option key={s.id} value={s.id}>{s.nom} · {s.batiment} · {s.capacite} places</option>)}
            </select>
          </label>
          <label className="text-sm">Date
            <input type="date" className={champ} value={date} min={formatDate(new Date())} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Début
              <input type="time" className={champ} value={debut} min="08:00" max="19:30" step={1800} onChange={(e) => setDebut(e.target.value)} />
            </label>
            <label className="text-sm">Durée
              <select className={champ} value={duree} onChange={(e) => setDuree(Number(e.target.value))}>
                {DUREES.map((d) => <option key={d} value={d}>{libelleDuree(d)}</option>)}
              </select>
            </label>
          </div>
          <label className="text-sm">Places nécessaires
            <input type="number" min={1} className={champ} placeholder="Celles de la salle choisie" value={capacite} onChange={(e) => setCapacite(e.target.value)} />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-1">Motif (obligatoire pour un amphithéâtre)
            <input className={champ} maxLength={500} value={motif} onChange={(e) => setMotif(e.target.value)} />
          </label>
        </div>

        {tousEquipements.length > 0 && (
          <fieldset className="mt-4">
            <legend className="text-sm text-slate-700">Équipements nécessaires</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {tousEquipements.map((nom) => (
                <label key={nom} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${
                  equipements.includes(nom) ? "border-teal-500 bg-teal-50 text-teal-800" : "border-slate-300 text-slate-600"}`}>
                  <input type="checkbox" className="sr-only" checked={equipements.includes(nom)} onChange={() => bascule(nom)} />
                  {nom}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <button onClick={verifier} disabled={chargement}
          className="mt-4 rounded bg-[#0F2A5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0c2249] disabled:opacity-60">
          {chargement ? "Recherche…" : "Vérifier la disponibilité"}
        </button>
      </section>

      {resultat && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          {salleId !== "" && !resultat.salleOccupee ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-teal-800">Cette salle est libre sur tout le créneau.</p>
              <button onClick={() => choisir(salleId as number)} className="rounded bg-teal-600 px-3 py-1.5 text-sm text-white hover:bg-teal-700">
                Réserver cette salle
              </button>
            </div>
          ) : (
            <p className="text-sm font-medium text-amber-800">
              {salleId !== "" ? "Cette salle est déjà réservée sur ce créneau. " : ""}
              {resultat.alternatives.length > 0
                ? `Salles libres de ${resultat.capaciteDemandee} places ou plus :`
                : "Aucune salle libre ne correspond à ces critères. Essayez une autre heure, moins de places ou moins d'équipements."}
            </p>
          )}

          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {resultat.alternatives.map((a) => (
              <li key={a.salle.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <button onClick={() => setSalleOuverte(a.salle.id)} className="text-left font-medium text-[#0F2A5C] hover:underline">
                    {a.salle.nom}
                  </button>
                  {a.memeBatiment && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-800">Même bâtiment</span>}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><Building2 size={13} />{a.salle.batiment}{a.salle.etage ? `, étage ${a.salle.etage}` : ""}</span>
                  <span className="inline-flex items-center gap-1"><Users size={13} />{a.salle.capacite} places{a.placesEnPlus > 0 ? ` (+${a.placesEnPlus})` : ""}</span>
                </p>
                {a.salle.equipements.length > 0 && (
                  <p className="mt-1 text-xs text-slate-600">{a.salle.equipements.map((e) => e.nom).join(", ")}</p>
                )}
                <button onClick={() => choisir(a.salle.id)} className="mt-2 rounded bg-teal-600 px-3 py-1 text-sm text-white hover:bg-teal-700">
                  Réserver cette salle
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CalendrierSemaine rafraichir={rafraichir} />
      {salleOuverte !== null && <HistoriqueSalleModal salleId={salleOuverte} onClose={() => setSalleOuverte(null)} />}
      {popup && <PopupMessage {...popup} onClose={() => setPopup(null)} />}
    </div>
  );
}