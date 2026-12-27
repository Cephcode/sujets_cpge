"use client";
// Choisir un nouveau mot de passe une fois connecté (comptes créés par e-mail),
// par exemple après un mot de passe temporaire donné par un administrateur.
// Aucun e-mail n'est nécessaire : la session prouve l'identité.
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ChangerMotDePasse() {
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [etat, setEtat] = useState<{ enCours?: boolean; message?: string; erreur?: boolean }>({});
  const champ = "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base";

  async function changer(e: React.FormEvent) {
    e.preventDefault();
    if (mdp.length < 8) return setEtat({ message: "8 caractères minimum.", erreur: true });
    if (mdp !== confirmation) return setEtat({ message: "Les deux mots de passe ne sont pas identiques.", erreur: true });
    setEtat({ enCours: true });
    const { error } = await createClient().auth.updateUser({ password: mdp });
    if (error) {
      const message = error.code === "same_password" ? "Choisissez un mot de passe différent de l'actuel."
        : error.code === "weak_password" ? "Mot de passe trop court : 8 caractères minimum."
        : "Le changement a échoué. Réessayez.";
      return setEtat({ message, erreur: true });
    }
    setMdp(""); setConfirmation("");
    setEtat({ message: "Mot de passe changé. Notez-le bien : il ne peut pas être réinitialisé par e-mail." });
  }

  return (
    <form onSubmit={changer} className="flex flex-col gap-4 rounded-xl border border-bordure bg-white p-5">
      <h2 className="text-[17px] font-semibold">Changer mon mot de passe</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 font-semibold">Nouveau mot de passe
          <input type="password" className={champ} value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" minLength={8} />
        </label>
        <label className="flex flex-col gap-2 font-semibold">Confirmation
          <input type="password" className={champ} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" />
        </label>
      </div>
      {etat.message && <p role={etat.erreur ? "alert" : "status"} className={`text-[15px] ${etat.erreur ? "text-alerte" : "text-vert-moyen"}`}>{etat.message}</p>}
      <button type="submit" disabled={etat.enCours} className="h-[52px] self-start rounded-lg bg-vert px-6 font-semibold text-white disabled:opacity-70">
        {etat.enCours ? "Un instant…" : "Changer le mot de passe"}
      </button>
    </form>
  );
}
