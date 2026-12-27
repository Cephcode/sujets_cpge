"use client";
// Formulaire de signalement d'un document.
import { useActionState, useState } from "react";
import Link from "next/link";
import { signalerDocument, type EtatSignalement } from "@/app/documents/[id]/signaler/actions";

export function FormulaireSignalement({ documentId, motifs }: { documentId: string; motifs: Record<string, string> }) {
  const [etat, envoyer, enCours] = useActionState<EtatSignalement, FormData>(signalerDocument, {});
  const [motif, setMotif] = useState("");

  if (etat.fait)
    return (
      <div className="flex flex-col gap-4 rounded-xl border border-bordure bg-white p-5">
        <p className="font-semibold text-vert">Merci, votre signalement est enregistré.</p>
        <p className="leading-relaxed">Les modérateurs vont vérifier ce document. Si plusieurs élèves le signalent, il est masqué en attendant leur décision.</p>
        <Link href="/parcourir" className="self-start rounded-lg bg-vert px-5 py-3 font-semibold text-white">Retour aux sujets</Link>
      </div>
    );

  return (
    <form action={envoyer} className="flex flex-col gap-4 rounded-xl border border-bordure bg-white p-5">
      <input type="hidden" name="document" value={documentId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Pourquoi signalez-vous ce document ?</legend>
        {Object.entries(motifs).map(([id, libelle]) => (
          <label key={id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3.5 text-[15px] ${motif === id ? "border-vert bg-vert-pale" : "border-bordure"}`}>
            <input type="radio" name="motif" value={id} checked={motif === id} onChange={() => setMotif(id)} required className="h-[18px] w-[18px] accent-vert" />
            {libelle}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-2 font-semibold">
        Précisions {motif === "autre" ? "(obligatoire)" : "(facultatif)"}
        <textarea name="commentaire" maxLength={500} rows={3} required={motif === "autre"}
          placeholder="Par exemple : le même sujet est déjà en ligne sous un autre titre."
          className="rounded-lg border border-bordure-champ p-3 text-base font-normal" />
      </label>
      {etat.erreur && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] text-alerte">{etat.erreur}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={enCours} className="h-[52px] rounded-lg bg-alerte px-6 font-semibold text-white disabled:opacity-70">
          {enCours ? "Un instant…" : "Envoyer le signalement"}
        </button>
        <Link href={`/documents/${documentId}`} className="flex h-[52px] items-center px-4 font-medium">Annuler</Link>
      </div>
    </form>
  );
}
