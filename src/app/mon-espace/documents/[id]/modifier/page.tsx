// Modifier les informations d'un de ses documents.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { chargerReferences } from "@/lib/references";
import { EnteteSite } from "@/components/site/EnteteSite";
import { FormulaireModification } from "@/components/espace/FormulaireModification";
import { Attente, Chargement } from "@/components/site/Chargement";

export const metadata: Metadata = { title: "Modifier un document | Sujets CPGE" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function Contenu({ params }: { params: PageProps<"/mon-espace/documents/[id]/modifier">["params"] }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  const moi = session?.claims?.sub;
  if (!moi) redirect(`/connexion?suivant=${encodeURIComponent(`/mon-espace/documents/${id}/modifier`)}`);
  if (!UUID.test(id)) notFound();

  const { data: doc } = await supabase.from("documents")
    .select("id, genre, titre, cpge_id, filiere_id, matiere_id, type_epreuve, chapitre_id, annee_scolaire, statut")
    .eq("id", id).eq("auteur_id", moi).in("statut", ["publie", "valide"]).maybeSingle();
  if (!doc) notFound();
  const [{ cpges, matieres }, chapitre] = await Promise.all([
    chargerReferences(),
    doc.chapitre_id ? supabase.from("chapitres").select("id, nom").eq("id", doc.chapitre_id).single() : Promise.resolve({ data: null }),
  ]);
  return <FormulaireModification doc={{ ...doc, chapitre: chapitre.data }} cpges={cpges} matieres={matieres} />;
}

export default function Modifier({ params }: PageProps<"/mon-espace/documents/[id]/modifier">) {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <EnteteSite />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-16">
        <Link href="/mon-espace" className="inline-flex min-h-8 items-center self-start text-sm text-vert underline">Mon espace</Link>
        <h1 className="text-[28px] font-bold tracking-tight">Modifier le document</h1>
        <Chargement attente={<Attente forme="formulaire" />}>
          <Contenu params={params} />
        </Chargement>
      </main>
    </div>
  );
}
