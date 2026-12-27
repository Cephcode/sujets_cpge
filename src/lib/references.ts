// Chargement des tables de référence (CPGE avec leurs filières, matières).
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CpgeAvecFilieres, Reference } from "@/components/publier/FormulairePublication";

export async function chargerReferences(supabase: SupabaseClient): Promise<{ cpges: CpgeAvecFilieres[]; matieres: Reference[] }> {
  const [{ data: cpge }, { data: filieres }, { data: liens }, { data: matieres }] = await Promise.all([
    supabase.from("cpge").select("id, nom, ordre").order("ordre"),
    supabase.from("filieres").select("id, nom, niveau, ordre").order("ordre"),
    supabase.from("cpge_filieres").select("cpge_id, filiere_id"),
    supabase.from("matieres").select("id, nom, ordre").order("ordre"),
  ]);
  return {
    cpges: (cpge ?? []).map((c) => ({
      id: c.id,
      nom: c.nom,
      filieres: (filieres ?? [])
        .filter((f) => liens?.some((l) => l.cpge_id === c.id && l.filiere_id === f.id))
        .map((f) => ({ id: f.id, nom: f.nom, niveau: f.niveau })),
    })),
    matieres: (matieres ?? []).map((m) => ({ id: m.id, nom: m.nom })),
  };
}
