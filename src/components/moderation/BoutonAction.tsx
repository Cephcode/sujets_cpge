"use client";
// Bouton de décision de modération : confirmation éventuelle, action serveur,
// puis rafraîchissement de la page.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function BoutonAction({ action, libelle, confirmation, style = "principal" }: {
  action: () => Promise<{ erreur?: string }>;
  libelle: string;
  confirmation?: string;
  style?: "principal" | "danger" | "secondaire";
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const classes = {
    principal: "border-0 bg-vert text-white",
    danger: "border border-bordure-champ bg-white text-alerte",
    secondaire: "border border-bordure-champ bg-white text-vert",
  }[style];
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" disabled={enCours}
        onClick={() => {
          if (confirmation && !confirm(confirmation)) return;
          demarrer(async () => {
            const r = await action();
            if (r.erreur) setErreur(r.erreur);
            else { setErreur(null); router.refresh(); }
          });
        }}
        className={`h-9 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50 ${classes}`}>
        {enCours ? "…" : libelle}
      </button>
      {erreur && <span role="alert" className="text-xs text-alerte">{erreur}</span>}
    </span>
  );
}
