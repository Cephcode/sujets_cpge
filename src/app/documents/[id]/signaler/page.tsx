// Signaler un document : élève connecté au profil complet seulement.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { EnteteSite } from "@/components/site/EnteteSite";
import { FormulaireSignalement } from "@/components/documents/FormulaireSignalement";
import { MOTIFS } from "@/lib/signalements";
import { Attente, Chargement } from "@/components/site/Chargement";

export const metadata: Metadata = { title: "Signaler un document | Sujets CPGE", robots: { index: false } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function Contenu({ params }: { params: PageProps<"/documents/[id]/signaler">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const etat = await lireEtatCompte(supabase);
  const ici = `/documents/${id}/signaler`;
  if (!etat.connecte) redirect(`/connexion?suivant=${encodeURIComponent(ici)}`);
  if (!etat.profilComplet && !etat.role) redirect(`/profil?suivant=${encodeURIComponent(ici)}`);

  const { data: doc } = await supabase.from("documents").select("id, titre, auteur_id")
    .eq("id", id).in("statut", ["publie", "valide"]).maybeSingle();
  if (!doc) notFound();
  if (doc.auteur_id === etat.userId)
    return <p className="rounded-lg bg-vert-pale p-4">C&apos;est votre propre document : vous pouvez le modifier ou le supprimer depuis <Link href="/mon-espace" className="font-semibold text-vert underline">Mon espace</Link>.</p>;
  if (!etat.profilComplet)
    return <p className="rounded-lg bg-vert-pale p-4">Pour signaler un document, complétez d&apos;abord <Link href={`/profil?suivant=${encodeURIComponent(ici)}`} className="font-semibold text-vert underline">votre profil d&apos;élève</Link>.</p>;

  return (
    <>
      <p className="text-[15px] text-texte-doux">Document : <Link href={`/documents/${doc.id}`} className="font-semibold text-texte">{doc.titre}</Link></p>
      <FormulaireSignalement documentId={doc.id} motifs={MOTIFS} />
    </>
  );
}

export default function Signaler({ params }: PageProps<"/documents/[id]/signaler">) {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <EnteteSite />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6 pb-16">
        <h1 className="text-[28px] font-bold tracking-tight">Signaler un document</h1>
        <Chargement attente={<Attente forme="formulaire" />}>
          <Contenu params={params} />
        </Chargement>
      </main>
    </div>
  );
}
