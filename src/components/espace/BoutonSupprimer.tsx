"use client";
// Suppression d'un document, après confirmation.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { supprimerDocument } from "@/app/mon-espace/actions";

export function BoutonSupprimer({ id, titre }: { id: string; titre: string }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  function supprimer() {
    if (!confirm(`Supprimer définitivement « ${titre} » ? Le fichier ne sera plus accessible.`)) return;
    demarrer(async () => {
      const r = await supprimerDocument(id);
      if (r.erreur) setErreur(r.erreur);
      else router.refresh();
    });
  }
  return (
    <>
      <button type="button" onClick={supprimer} disabled={enCours} aria-label={`Supprimer ${titre}`}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-bordure bg-white text-alerte disabled:opacity-50">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
      </button>
      {erreur && <span role="alert" className="text-xs text-alerte">{erreur}</span>}
    </>
  );
}
