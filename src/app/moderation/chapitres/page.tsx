// Chapitres créés par les élèves, à vérifier : valider, renommer ou fusionner.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleConnecte } from "@/lib/moderation";
import { LigneChapitre } from "@/components/moderation/LigneChapitre";

async function Liste() {
  const supabase = await createClient();
  if (!(await roleConnecte(supabase))) notFound();
  const [{ data: aVerifier }, { data: tous }, { data: matieres }, { data: exercices }] = await Promise.all([
    supabase.from("chapitres").select("id, nom, matiere_id").eq("verifie", false).order("matiere_id").order("nom"),
    supabase.from("chapitres").select("id, nom, matiere_id").order("nom"),
    supabase.from("matieres").select("id, nom"),
    supabase.from("documents").select("chapitre_id").eq("genre", "exercice"),
  ]);
  const compte = (id: string) => (exercices ?? []).filter((e) => e.chapitre_id === id).length;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">Chapitres à vérifier</h1>
        <p className="text-[15px] text-texte-doux">Créés par les élèves en publiant un exercice. Fusionnez les doublons (par exemple « Série entière » et « Séries entières »).</p>
      </div>
      <section className="overflow-hidden rounded-xl border border-bordure bg-white">
        {!aVerifier?.length ? (
          <p className="p-6 text-center text-texte-doux">Aucun chapitre à vérifier.</p>
        ) : (
          <ul className="divide-y divide-bordure">
            {aVerifier.map((c) => (
              <LigneChapitre key={c.id}
                chapitre={{ id: c.id, nom: c.nom, matiere: matieres?.find((m) => m.id === c.matiere_id)?.nom ?? c.matiere_id, exercices: compte(c.id) }}
                autres={(tous ?? []).filter((x) => x.matiere_id === c.matiere_id && x.id !== c.id).map((x) => ({ id: x.id, nom: x.nom }))} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function PageChapitres() {
  return <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}><Liste /></Suspense>;
}
