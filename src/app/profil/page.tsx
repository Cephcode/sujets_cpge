// Étape 2 de l'inscription : profil élève (maquette MobileProfil).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { cheminInterne } from "@/lib/navigation";
import { cpgesAvecFilieres } from "@/lib/references-publiques";
import { FormulaireProfil, type OptionCpge } from "@/components/profil/FormulaireProfil";
import { BoutonDeconnexion } from "@/components/auth/BoutonDeconnexion";
import { Attente, Chargement } from "@/components/site/Chargement";

export const metadata: Metadata = { title: "Votre profil d'élève | Sujets CPGE" };

// Google ne donne que le nom complet : dernier mot = nom, le reste = prénom.
function decouperNomComplet(nomComplet: unknown): { nom: string; prenom: string } {
  if (typeof nomComplet !== "string" || !nomComplet.trim()) return { nom: "", prenom: "" };
  const mots = nomComplet.trim().split(/\s+/);
  if (mots.length === 1) return { nom: "", prenom: mots[0] };
  return { nom: mots[mots.length - 1], prenom: mots.slice(0, -1).join(" ") };
}

async function Contenu({ parametres }: { parametres: PageProps<"/profil">["searchParams"] }) {
  const p = await parametres;
  const suivant = cheminInterne(p.suivant);
  const supabase = await createClient();
  const etat = await lireEtatCompte(supabase);

  if (!etat.connecte) redirect(`/connexion?suivant=${encodeURIComponent("/profil")}`);
  if (etat.profilComplet) redirect(suivant);

  const [liste, { data: utilisateur }] = await Promise.all([cpgesAvecFilieres(), supabase.auth.getUser()]);
  const cpges: OptionCpge[] = liste.map((c) => ({ id: c.id, nomCourt: c.nom_court, filieres: c.filieres }));
  const meta = utilisateur.user?.user_metadata ?? {};
  const { nom, prenom } = decouperNomComplet(meta.full_name ?? meta.name);

  return (
    <FormulaireProfil
      cpges={cpges}
      nomInitial={nom}
      prenomInitial={prenom}
      depuisGoogle={Boolean(nom || prenom)}
      suivant={suivant}
    />
  );
}

export default function PageProfil({ searchParams }: PageProps<"/profil">) {
  return (
    <main className="flex flex-1 flex-col">
      <section className="bg-vert-pale px-4 pt-1.5 pb-6">
        <div className="mx-auto flex max-w-md flex-col gap-2.5">
          <Link href="/" aria-label="Retour à l'accueil" className="-ml-2.5 flex h-11 w-11 items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </Link>
          <div className="mt-1 flex flex-col gap-2">
            <span className="text-sm font-semibold text-texte-moyen">Étape 2 sur 2</span>
            <div className="flex gap-1.5" aria-hidden="true">
              <span className="h-1 flex-1 rounded-sm bg-vert" />
              <span className="h-1 flex-1 rounded-sm bg-vert" />
            </div>
          </div>
          <h1 className="mt-2.5 text-[30px] leading-tight font-bold tracking-tight">Votre profil d&apos;élève</h1>
          <p className="text-base leading-normal text-texte-moyen">
            Ces informations rattachent vos documents à votre CPGE.
          </p>
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 pt-6 pb-7">
        <Chargement attente={<Attente forme="formulaire" />}>
          <Contenu parametres={searchParams} />
        </Chargement>
        <div className="self-start"><BoutonDeconnexion /></div>
      </div>
    </main>
  );
}
