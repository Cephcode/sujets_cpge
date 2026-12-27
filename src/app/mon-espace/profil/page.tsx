// Modifier mon profil (CPGE, filière, nom, prénom).
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { chargerReferences } from "@/lib/references";
import { EnteteSite } from "@/components/site/EnteteSite";
import { FormulaireProfilModifie } from "@/components/espace/FormulaireProfilModifie";
import { ChangerMotDePasse } from "@/components/espace/ChangerMotDePasse";
import { Attente, Chargement } from "@/components/site/Chargement";

export const metadata: Metadata = { title: "Modifier mon profil | Sujets CPGE" };

async function Contenu() {
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  const moi = session?.claims?.sub;
  if (!moi) redirect("/connexion?suivant=%2Fmon-espace%2Fprofil");
  const [{ data: profil }, { data: prive }, { cpges }, { data: utilisateur }] = await Promise.all([
    supabase.from("profils").select("nom, prenom, cpge_id, filiere_id").eq("id", moi).maybeSingle(),
    supabase.from("profils_prives").select("ine").eq("id", moi).maybeSingle(),
    chargerReferences(),
    supabase.auth.getUser(),
  ]);
  if (!profil) redirect("/profil?suivant=%2Fmon-espace");
  // Le mot de passe ne concerne que les comptes créés par e-mail (pas Google).
  const parEmail = utilisateur.user?.identities?.some((i) => i.provider === "email");
  return (
    <>
      <FormulaireProfilModifie profil={profil} cpges={cpges} ineMasque={prive?.ine ? `••••••${prive.ine.slice(-4)}` : "non renseigné"} />
      {parEmail && <ChangerMotDePasse />}
    </>
  );
}

export default function ModifierProfil() {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <EnteteSite />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-16">
        <Link href="/mon-espace" className="inline-flex min-h-8 items-center self-start text-sm text-vert underline">Mon espace</Link>
        <h1 className="text-[28px] font-bold tracking-tight">Modifier mon profil</h1>
        <Chargement attente={<Attente forme="formulaire" />}>
          <Contenu />
        </Chargement>
      </main>
    </div>
  );
}
