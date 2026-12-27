// Tables de référence (CPGE avec leurs filières, matières), lues dans le cache
// partagé (voir references-publiques.ts).
import "server-only";
import type { CpgeAvecFilieres, Reference } from "@/components/publier/FormulairePublication";
import { cpgesAvecFilieres, referencesPubliques } from "@/lib/references-publiques";

export async function chargerReferences(): Promise<{ cpges: CpgeAvecFilieres[]; matieres: Reference[] }> {
  const [cpges, { matieres }] = await Promise.all([cpgesAvecFilieres(), referencesPubliques()]);
  return { cpges: cpges.map(({ id, nom, filieres }) => ({ id, nom, filieres })), matieres };
}
