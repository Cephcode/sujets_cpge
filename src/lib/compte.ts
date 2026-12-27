// État du compte connecté et destination après connexion.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type EtatCompte = {
  connecte: boolean;
  userId?: string;
  email?: string;
  role?: "moderateur" | "administrateur";
  profilComplet: boolean;
};

// Lit la session puis, si connecté, le rôle et la présence de l'INE (droits RLS :
// chacun ne voit que ses propres lignes).
export async function lireEtatCompte(supabase: SupabaseClient): Promise<EtatCompte> {
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { connecte: false, profilComplet: false };

  const [role, ine] = await Promise.all([
    supabase.from("roles").select("role").eq("user_id", userId).maybeSingle(),
    supabase.from("profils_prives").select("id").eq("id", userId).maybeSingle(),
  ]);
  return {
    connecte: true,
    userId,
    email: data.claims.email as string | undefined,
    role: role.data?.role,
    profilComplet: Boolean(ine.data),
  };
}

// Après connexion : un élève sans profil complet termine d'abord son inscription.
// Les modérateurs et administrateurs en sont dispensés (pas besoin d'INE pour gérer).
export async function destinationApresConnexion(supabase: SupabaseClient, suivant: string): Promise<string> {
  const etat = await lireEtatCompte(supabase);
  if (etat.role && suivant === "/") return "/moderation"; // ce qui attend le modérateur
  if (!etat.connecte || etat.profilComplet || etat.role) return suivant;
  return suivant === "/" ? "/profil" : `/profil?suivant=${encodeURIComponent(suivant)}`;
}
