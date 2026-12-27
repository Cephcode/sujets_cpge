// Outils de la modération (serveur).
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Rôle de l'utilisateur connecté (chacun lit sa propre ligne dans « roles »).
export async function roleConnecte(supabase: SupabaseClient): Promise<{ userId: string; role: string } | null> {
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: r } = await supabase.from("roles").select("role").eq("user_id", userId).maybeSingle();
  return r ? { userId, role: r.role } : null;
}

// Ce qui attend les modérateurs (affiché dès la connexion et dans le menu).
export async function compterAttente(supabase: SupabaseClient) {
  const [revue, signalements, chapitres] = await Promise.all([
    supabase.from("documents").select("*", { count: "exact", head: true }).eq("statut", "publie"),
    supabase.from("documents").select("*", { count: "exact", head: true }).eq("statut", "masque"),
    supabase.from("chapitres").select("*", { count: "exact", head: true }).eq("verifie", false),
  ]);
  const n = { revue: revue.count ?? 0, signalements: signalements.count ?? 0, chapitres: chapitres.count ?? 0 };
  return { ...n, total: n.revue + n.signalements + n.chapitres };
}
