"use client";
// Un compte dans l'administration : rôle, mot de passe temporaire, INE, suppression.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changerRole, corrigerIne, reinitialiserMotDePasse, supprimerCompte } from "@/app/moderation/comptes/actions";

export type Compte = {
  id: string; email: string; nom: string | null; cpge: string | null; filiere: string | null;
  ineMasque: string | null; role: string; parEmail: boolean; parGoogle: boolean; moi: boolean; documents: number;
};

export function CarteCompte({ compte }: { compte: Compte }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [role, setRole] = useState(compte.role);
  const [ine, setIne] = useState("");
  const [message, setMessage] = useState<{ texte: string; erreur?: boolean } | null>(null);
  const [motDePasse, setMotDePasse] = useState<string | null>(null);
  const agir = (action: () => Promise<{ erreur?: string; motDePasse?: string }>, succes: string) =>
    demarrer(async () => {
      const r = await action();
      if (r.erreur) return setMessage({ texte: r.erreur, erreur: true });
      if (r.motDePasse) setMotDePasse(r.motDePasse);
      setMessage({ texte: succes });
      router.refresh();
    });
  const bouton = "h-9 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50";
  const champ = "h-9 rounded-lg border border-bordure-champ bg-white px-2.5 text-[14px]";

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-bordure bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-semibold">{compte.nom ?? "Sans profil élève"}{compte.moi ? " (vous)" : ""}</span>
          <span className="text-[13px] text-texte-doux wrap-anywhere">{compte.email} · {compte.parGoogle ? "Google" : ""}{compte.parGoogle && compte.parEmail ? " et " : ""}{compte.parEmail ? "e-mail" : ""}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {compte.cpge && <span className="rounded bg-vert-pale px-2 py-0.5 text-vert">{compte.cpge}{compte.filiere ? ` · ${compte.filiere}` : ""}</span>}
          {compte.ineMasque && <span className="rounded border border-bordure px-2 py-0.5 text-texte-moyen">INE {compte.ineMasque}</span>}
          <span className="rounded border border-bordure px-2 py-0.5 text-texte-moyen">{compte.documents} document{compte.documents > 1 ? "s" : ""}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[13px] text-texte-doux" htmlFor={`role-${compte.id}`}>Rôle</label>
        <select id={`role-${compte.id}`} value={role} onChange={(e) => setRole(e.target.value)} className={champ}>
          <option value="eleve">Élève</option>
          <option value="moderateur">Modérateur</option>
          <option value="administrateur">Administrateur</option>
        </select>
        <button type="button" disabled={enCours || role === compte.role} onClick={() => agir(() => changerRole(compte.id, role), "Rôle mis à jour.")}
          className={`${bouton} bg-vert text-white`}>Appliquer</button>
      </div>

      {compte.ineMasque && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input value={ine} onChange={(e) => setIne(e.target.value)} placeholder="N suivi de 11 chiffres" aria-label="INE corrigé"
            autoComplete="off" className={`${champ} w-full min-w-0 sm:max-w-xs sm:flex-1`} />
          <button type="button" disabled={enCours || !ine.trim()} onClick={() => agir(() => corrigerIne(compte.id, ine), "INE corrigé.")}
            className={`${bouton} self-start border border-bordure-champ bg-white text-vert sm:self-auto`}>Corriger l&apos;INE</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-bordure pt-3">
        {compte.parEmail && (
          <button type="button" disabled={enCours}
            onClick={() => { if (confirm("Remplacer le mot de passe de ce compte par un mot de passe temporaire ?")) agir(() => reinitialiserMotDePasse(compte.id), "Mot de passe réinitialisé."); }}
            className={`${bouton} border border-bordure-champ bg-white text-vert`}>Réinitialiser le mot de passe</button>
        )}
        {!compte.moi && (
          <button type="button" disabled={enCours}
            onClick={() => { if (confirm(`Supprimer définitivement le compte ${compte.email} et ses ${compte.documents} document(s) ?`)) agir(() => supprimerCompte(compte.id), "Compte supprimé."); }}
            className={`${bouton} border border-bordure-champ bg-white text-alerte`}>Supprimer le compte</button>
        )}
      </div>

      {motDePasse && (
        <div role="status" className="rounded-lg bg-attente-pale p-3 text-[14px] text-attente">
          Mot de passe temporaire : <strong className="font-mono text-base select-all">{motDePasse}</strong>
          <br />Transmettez-le à l&apos;élève (il ne sera plus affiché). Conseillez-lui d&apos;en choisir un nouveau dans « Mon espace », puis « Modifier mon profil ».
        </div>
      )}
      {message && !motDePasse && <p role={message.erreur ? "alert" : "status"} className={`text-sm ${message.erreur ? "text-alerte" : "text-vert-moyen"}`}>{message.texte}</p>}
    </article>
  );
}
