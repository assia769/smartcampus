import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getDemandesEnAttente, heure, refuserDemande, validerDemande, type ReservationResp,
} from "../api/planning";
import { expliquer, type Explication } from "../api/erreurs";
import PopupMessage from "../components/PopupMessage";

type Popup = Explication & { type: "erreur" | "info" | "succes" };

const jourLong = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function DemandesAmphiPage() {
  const [demandes, setDemandes] = useState<ReservationResp[] | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [aRefuser, setARefuser] = useState<ReservationResp | null>(null);
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState<number | null>(null);

  const charger = useCallback(async () => {
    try {
      setDemandes(await getDemandesEnAttente());
    } catch (e) {
      setDemandes([]);
      setPopup({ type: "erreur", ...expliquer(e) });
    }
  }, []);

  useEffect(() => { void charger(); }, [charger]);

  async function valider(d: ReservationResp) {
    setEnCours(d.id);
    try {
      await validerDemande(d.id);
      setPopup({
        type: "succes", titre: "Demande validée",
        message: `${d.salleNom}, ${jourLong(d.dateDebut)}, de ${heure(d.dateDebut)} à ${heure(d.dateFin)}, pour ${d.demandeurNom}.`,
        conseil: "La réservation est confirmée : le créneau est maintenant bloqué pour les autres utilisateurs.",
      });
    } catch (e) {
      setPopup({ type: "erreur", ...expliquer(e) });
    } finally {
      setEnCours(null);
      await charger();
    }
  }

  async function confirmerRefus() {
    if (!aRefuser || !motif.trim()) return;
    const d = aRefuser;
    setEnCours(d.id);
    try {
      await refuserDemande(d.id, motif.trim());
      setARefuser(null); setMotif("");
      setPopup({
        type: "info", titre: "Demande refusée",
        message: `La demande de ${d.demandeurNom} pour ${d.salleNom} a été refusée.`,
        conseil: "Le motif saisi sera visible par le demandeur dans « Mes réservations ».",
      });
    } catch (e) {
      setARefuser(null);
      setPopup({ type: "erreur", ...expliquer(e) });
    } finally {
      setEnCours(null);
      await charger();
    }
  }

  return (
    <div className="mx-auto max-w-4xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#0F2A5C]">Demandes à valider</h1>
          <p className="text-sm text-slate-500">Amphithéâtres demandés par les enseignants et les étudiants, à accepter ou refuser.</p>
        </div>
        <Link to="/dashboard" className="text-sm text-teal-700 hover:underline">Retour au tableau de bord</Link>
      </div>

      {demandes === null && <p className="mt-6 text-sm text-slate-500">Chargement…</p>}
      {demandes?.length === 0 && (
        <p className="mt-6 rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Aucune demande en attente. Tout est à jour.
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {demandes?.map((d) => (
          <li key={d.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-[#0F2A5C]">{d.salleNom} <span className="text-sm font-normal text-slate-500">· bâtiment {d.batiment}</span></p>
                <p className="text-sm text-slate-700">{jourLong(d.dateDebut)}, de {heure(d.dateDebut)} à {heure(d.dateFin)}</p>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">En attente</span>
            </div>

            <p className="mt-2 text-sm text-slate-600">Demandeur : <b>{d.demandeurNom}</b> ({d.demandeurEmail})</p>
            <p className="text-sm text-slate-600">Motif : {d.motif ?? <i>non renseigné</i>}</p>

            {d.conflit && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
                Conflit : une réservation confirmée occupe déjà ce créneau. Vous ne pourrez pas valider cette demande.
              </p>
            )}

            <div className="mt-3 flex gap-2">
              <button onClick={() => valider(d)} disabled={enCours === d.id || d.conflit}
                className="rounded bg-teal-600 px-3 py-1.5 text-sm text-white hover:bg-teal-700 disabled:opacity-50">
                Valider
              </button>
              <button onClick={() => { setARefuser(d); setMotif(""); }} disabled={enCours === d.id}
                className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
                Refuser
              </button>
            </div>
          </li>
        ))}
      </ul>

      {aRefuser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setARefuser(null)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-900">Refuser la demande</h2>
            <p className="mt-1 text-sm text-slate-600">
              {aRefuser.salleNom}, {jourLong(aRefuser.dateDebut)}, {heure(aRefuser.dateDebut)} à {heure(aRefuser.dateFin)} — {aRefuser.demandeurNom}
            </p>
            <label className="mt-4 block text-sm">Motif du refus (obligatoire)
              <textarea autoFocus value={motif} maxLength={500} rows={4} onChange={(e) => setMotif(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                placeholder="Ex. : l'amphithéâtre est réservé pour un examen ce jour-là." />
            </label>
            <p className="text-right text-xs text-slate-400">{motif.length}/500</p>
            <div className="mt-3 flex justify-end gap-2">
              <button onClick={() => setARefuser(null)} className="rounded px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">Annuler</button>
              <button onClick={confirmerRefus} disabled={!motif.trim() || enCours === aRefuser.id}
                className="rounded bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50">
                Confirmer le refus
              </button>
            </div>
          </div>
        </div>
      )}

      {popup && <PopupMessage {...popup} onClose={() => setPopup(null)} />}
    </div>
  );
}