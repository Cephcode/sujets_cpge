// Page Publier : réservée aux élèves au profil complet.
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { FormulairePublication, type CpgeAvecFilieres } from "@/components/publier/FormulairePublication";

export const metadata: Metadata = { title: "Publier un document | Sujets CPGE" };

async function Contenu() {
  const supabase = await createClient();
  const etat = await lireEtatCompte(supabase);
  if (!etat.connecte) redirect("/connexion?suivant=%2Fpublier");
  if (!etat.profilComplet) {
    if (!etat.role) redirect("/profil?suivant=%2Fpublier");
    return (
      <p className="rounded-lg bg-vert-pale p-4">
        Votre compte d&apos;administration n&apos;a pas de profil élève. Pour publier, complétez d&apos;abord{" "}
        <Link href="/profil?suivant=%2Fpublier" className="font-semibold text-vert underline">votre profil d&apos;élève</Link>.
      </p>
    );
  }

  const [{ data: profil }, { data: cpge }, { data: filieres }, { data: liens }, { data: matieres }] = await Promise.all([
    supabase.from("profils").select("cpge_id, filiere_id").eq("id", etat.userId!).single(),
    supabase.from("cpge").select("id, nom, ordre").order("ordre"),
    supabase.from("filieres").select("id, nom, niveau, ordre").order("ordre"),
    supabase.from("cpge_filieres").select("cpge_id, filiere_id"),
    supabase.from("matieres").select("id, nom, ordre").order("ordre"),
  ]);
  const cpges: CpgeAvecFilieres[] = (cpge ?? []).map((c) => ({
    id: c.id,
    nom: c.nom,
    filieres: (filieres ?? [])
      .filter((f) => liens?.some((l) => l.cpge_id === c.id && l.filiere_id === f.id))
      .map((f) => ({ id: f.id, nom: f.nom, niveau: f.niveau })),
  }));

  return (
    <FormulairePublication
      cpges={cpges}
      matieres={(matieres ?? []).map((m) => ({ id: m.id, nom: m.nom }))}
      cpgeProfil={profil?.cpge_id ?? cpges[0]?.id ?? ""}
      filiereProfil={profil?.filiere_id ?? ""}
    />
  );
}

export default function PagePublier() {
  return (
    <main className="flex-1 bg-fond">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 pt-6 pb-16 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Link href="/" className="inline-flex min-h-8 items-center self-start text-sm text-vert underline">Accueil</Link>
            <h1 className="text-[28px] font-bold tracking-tight lg:text-[32px]">Publier un document</h1>
            <p className="text-[15px] text-texte-doux">
              Votre CPGE est reprise de votre profil. Le document est visible dès sa publication.
            </p>
          </div>
          <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}>
            <Contenu />
          </Suspense>
        </div>
        <aside className="flex flex-col gap-4 lg:w-80 lg:flex-none">
          <div className="flex flex-col gap-3 rounded-xl bg-vert-fonce p-5 text-texte-sur-fonce">
            <span className="text-[11px] tracking-wider text-menthe uppercase">Comment ça marche</span>
            <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-sm leading-normal">
              <li>Votre document est en ligne immédiatement.</li>
              <li>Chaque semaine, les modérateurs vérifient les nouveaux dépôts.</li>
              <li>Un document hors charte est retiré, et vous en êtes informé dans votre espace.</li>
            </ol>
          </div>
          <div className="flex flex-col gap-2.5 rounded-xl border border-bordure bg-white p-5 text-sm leading-normal">
            <span className="font-semibold">Avant de publier</span>
            <span>Scannez à plat, en bonne lumière, une page par image.</span>
            <span>Vérifiez que le sujet n&apos;est pas déjà en ligne.</span>
            <span>Masquez les noms et notes sur les copies.</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
