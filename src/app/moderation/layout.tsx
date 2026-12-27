// Mise en page de la modération (maquette Modération) : menu avec compteurs.
import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { compterAttente, roleConnecte } from "@/lib/moderation";
import { EnteteSite } from "@/components/site/EnteteSite";
import { BoutonDeconnexion } from "@/components/auth/BoutonDeconnexion";
import { LienMenu } from "@/components/moderation/LienMenu";

export const metadata: Metadata = { title: "Modération | Sujets CPGE", robots: { index: false } };

async function Menu() {
  const supabase = await createClient();
  const r = await roleConnecte(supabase);
  if (!r) return null;
  const n = await compterAttente(supabase);
  const lien = (href: string, libelle: string, nb: number, alerte = false) => (
    <LienMenu href={href}>
      {libelle}
      {nb > 0 && (
        <span className={`ml-auto rounded-full px-2 text-xs ${alerte ? "bg-jaune text-sur-jaune" : "bg-white/15 text-white lg:bg-transparent"}`}>{nb}</span>
      )}
    </LienMenu>
  );
  // Téléphone : rubriques sur une ligne qui défile sur le côté, rôle et déconnexion
  // sur une seule ligne dessous. Ordinateur : colonne à gauche.
  return (
    <nav aria-label="Modération" className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-vert-fonce p-2 lg:w-60 lg:flex-none lg:gap-1 lg:p-3.5">
      <div data-defile="oui" className="-mx-2 flex gap-1 overflow-x-auto px-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {lien("/moderation", "Revue de la semaine", n.revue)}
        {lien("/moderation/signalements", "Signalements", n.signalements, true)}
        {lien("/moderation/chapitres", "Chapitres à vérifier", n.chapitres)}
        {r.role === "administrateur" && lien("/moderation/comptes", "Comptes et rôles", 0)}
      </div>
      <div className="flex items-center justify-between border-t border-white/15 pt-1 lg:mt-2 lg:flex-col lg:items-stretch lg:pt-3">
        <span className="px-3 text-xs text-texte-sur-fonce">{r.role === "administrateur" ? "Administrateur" : "Modérateur"}</span>
        <BoutonDeconnexion variante="sur-fonce" />
      </div>
    </nav>
  );
}

export default function MiseEnPageModeration({ children }: LayoutProps<"/moderation">) {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <EnteteSite />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-6 pb-16 lg:flex-row lg:items-start">
        <Suspense fallback={null}><Menu /></Suspense>
        <main className="flex min-w-0 flex-1 flex-col gap-5">{children}</main>
      </div>
    </div>
  );
}
