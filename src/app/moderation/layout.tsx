// Mise en page de la modération (maquette Modération) : menu avec compteurs.
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { compterAttente, roleConnecte } from "@/lib/moderation";
import { EnteteSite } from "@/components/site/EnteteSite";
import { BoutonDeconnexion } from "@/components/auth/BoutonDeconnexion";

export const metadata: Metadata = { title: "Modération | Sujets CPGE", robots: { index: false } };

async function Menu() {
  const supabase = await createClient();
  const r = await roleConnecte(supabase);
  if (!r) return null;
  const n = await compterAttente(supabase);
  const lien = (href: string, libelle: string, nb: number, alerte = false) => (
    <Link href={href} className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-texte-sur-fonce hover:bg-white/10">
      {libelle}
      {nb > 0 && (
        <span className={`ml-auto rounded-full px-2 text-xs ${alerte ? "bg-jaune text-sur-jaune" : "text-white"}`}>{nb}</span>
      )}
    </Link>
  );
  return (
    <nav aria-label="Modération" className="flex flex-col gap-1 rounded-xl bg-vert-fonce p-3.5 lg:w-60 lg:flex-none">
      {lien("/moderation", "Revue de la semaine", n.revue)}
      {lien("/moderation/signalements", "Signalements", n.signalements, true)}
      {lien("/moderation/chapitres", "Chapitres à vérifier", n.chapitres)}
      {r.role === "administrateur" && lien("/moderation/comptes", "Comptes et rôles", 0)}
      <span className="mt-2 border-t border-white/15 px-3 pt-3 text-xs text-texte-sur-fonce">
        {r.role === "administrateur" ? "Administrateur" : "Modérateur"}
      </span>
      <BoutonDeconnexion variante="sur-fonce" />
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
