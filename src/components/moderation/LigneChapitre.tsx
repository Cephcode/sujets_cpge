"use client";
// Un chapitre à vérifier : valider, renommer, ou fusionner avec un autre.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fusionnerChapitres, renommerChapitre, verifierChapitre } from "@/app/moderation/actions";

export function LigneChapitre({ chapitre, autres }: {
  chapitre: { id: string; nom: string; matiere: string; exercices: number };
  autres: { id: string; nom: string }[];
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [nom, setNom] = useState(chapitre.nom);
  const [cible, setCible] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const agir = (action: () => Promise<{ erreur?: string }>) =>
    demarrer(async () => { const r = await action(); if (r.erreur) setErreur(r.erreur); else { setErreur(null); router.refresh(); } });
  const bouton = "h-9 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50";

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{chapitre.nom}</span>
        <span className="text-[12.5px] text-texte-doux">{chapitre.matiere} · {chapitre.exercices} exercice{chapitre.exercices > 1 ? "s" : ""}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={enCours} onClick={() => agir(() => verifierChapitre(chapitre.id))} className={`${bouton} bg-vert text-white`}>
          Valider tel quel
        </button>
        <input value={nom} onChange={(e) => setNom(e.target.value)} aria-label="Nouveau nom" maxLength={80}
          className="h-9 min-w-0 flex-1 rounded-lg border border-bordure-champ px-2.5 text-[14px] sm:max-w-xs" />
        <button type="button" disabled={enCours || nom.trim() === chapitre.nom} onClick={() => agir(() => renommerChapitre(chapitre.id, nom))}
          className={`${bouton} border border-bordure-champ bg-white text-vert`}>
          Renommer
        </button>
      </div>
      {autres.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select value={cible} onChange={(e) => setCible(e.target.value)} aria-label="Fusionner avec"
            className="h-9 min-w-0 flex-1 rounded-lg border border-bordure-champ bg-white px-2 text-[14px] sm:max-w-xs">
            <option value="">Fusionner avec un autre chapitre…</option>
            {autres.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>)}
          </select>
          <button type="button" disabled={enCours || !cible}
            onClick={() => { if (confirm(`Déplacer les exercices de « ${chapitre.nom} » vers le chapitre choisi, puis supprimer « ${chapitre.nom} » ?`)) agir(() => fusionnerChapitres(chapitre.id, cible)); }}
            className={`${bouton} border border-bordure-champ bg-white text-alerte`}>
            Fusionner
          </button>
        </div>
      )}
      {erreur && <p role="alert" className="text-sm text-alerte">{erreur}</p>}
    </li>
  );
}
