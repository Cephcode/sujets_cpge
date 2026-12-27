// Listes qui changent rarement (CPGE, filières, matières), mises en cache par
// Next.js (« use cache ») : moins d'allers-retours vers la base en Irlande, donc
// des pages plus rapides depuis le Burkina. Connexion sans cookie ni session :
// ces données sont publiques et identiques pour tout le monde.
import "server-only";
import { cacheLife } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export type Reference = { id: string; nom: string };
export type Cpge = Reference & { nom_court: string };
export type Filiere = Reference & { niveau: number };

export async function referencesPubliques(): Promise<{
  cpge: Cpge[]; filieres: Filiere[]; matieres: Reference[]; liens: { cpge_id: string; filiere_id: string }[];
}> {
  "use cache";
  cacheLife("hours");
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [cpge, filieres, matieres, liens] = await Promise.all([
    supabase.from("cpge").select("id, nom, nom_court, ordre").order("ordre"),
    supabase.from("filieres").select("id, nom, niveau, ordre").order("ordre"),
    supabase.from("matieres").select("id, nom, ordre").order("ordre"),
    supabase.from("cpge_filieres").select("cpge_id, filiere_id"),
  ]);
  return {
    cpge: (cpge.data ?? []).map(({ id, nom, nom_court }) => ({ id, nom, nom_court })),
    filieres: (filieres.data ?? []).map(({ id, nom, niveau }) => ({ id, nom, niveau })),
    matieres: (matieres.data ?? []).map(({ id, nom }) => ({ id, nom })),
    liens: liens.data ?? [],
  };
}

// Chaque CPGE avec les filières qu'elle propose (formulaires de publication et de profil).
export async function cpgesAvecFilieres() {
  const { cpge, filieres, liens } = await referencesPubliques();
  return cpge.map((c) => ({
    ...c,
    filieres: filieres.filter((f) => liens.some((l) => l.cpge_id === c.id && l.filiere_id === f.id)),
  }));
}
