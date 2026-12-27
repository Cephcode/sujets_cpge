"use server";
// Administration des comptes (administrateurs seulement) : rôles, mot de passe,
// INE, suppression. Chaque action revérifie que l'utilisateur est administrateur.
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roleConnecte } from "@/lib/moderation";
import { supprimerFichiers } from "@/lib/quarantaine";

type Resultat = { erreur?: string; motDePasse?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function administrateur() {
  const supabase = await createClient();
  const r = await roleConnecte(supabase);
  return r?.role === "administrateur" ? { supabase, moi: r.userId } : null;
}

export async function changerRole(userId: string, role: string): Promise<Resultat> {
  const a = await administrateur();
  if (!a) return { erreur: "Réservé aux administrateurs." };
  if (!UUID.test(userId)) return { erreur: "Compte introuvable." };
  if (role === "eleve") {
    const { error } = await a.supabase.from("roles").delete().eq("user_id", userId);
    if (error) return { erreur: error.message.includes("au moins un administrateur") ? "Impossible : il doit rester au moins un administrateur." : "Action impossible." };
  } else if (role === "moderateur" || role === "administrateur") {
    const { error } = await a.supabase.from("roles").upsert({ user_id: userId, role, attribue_par: a.moi, attribue_le: new Date().toISOString() });
    if (error) return { erreur: error.message.includes("au moins un administrateur") ? "Impossible : il doit rester au moins un administrateur." : "Action impossible." };
  } else return { erreur: "Rôle inconnu." };
  revalidatePath("/moderation/comptes");
  return {};
}

// Mot de passe temporaire lisible (sans caractères ambigus), montré une seule fois.
function motDePasseTemporaire(): string {
  const lettres = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ", chiffres = "23456789";
  const tirer = (s: string, n: number) => Array.from({ length: n }, () => s[randomInt(s.length)]).join("");
  return `${tirer(lettres, 4)}-${tirer(chiffres, 4)}-${tirer(lettres, 4)}`;
}

export async function reinitialiserMotDePasse(userId: string): Promise<Resultat> {
  const a = await administrateur();
  if (!a) return { erreur: "Réservé aux administrateurs." };
  if (!UUID.test(userId)) return { erreur: "Compte introuvable." };
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(userId);
  const parEmail = data.user?.identities?.some((i) => i.provider === "email");
  if (!parEmail) return { erreur: "Ce compte se connecte avec Google : il n'a pas de mot de passe sur le site." };
  const motDePasse = motDePasseTemporaire();
  const { error } = await admin.auth.admin.updateUserById(userId, { password: motDePasse });
  if (error) return { erreur: "La réinitialisation a échoué. Réessayez." };
  return { motDePasse };
}

export async function corrigerIne(userId: string, ine: string): Promise<Resultat> {
  const a = await administrateur();
  if (!a) return { erreur: "Réservé aux administrateurs." };
  const propre = ine.replace(/\s/g, "").toUpperCase();
  if (!/^N[0-9]{11}$/.test(propre)) return { erreur: "L'INE commence par la lettre N, suivie de 11 chiffres." };
  const { data, error } = await a.supabase.from("profils_prives").update({ ine: propre }).eq("id", userId).select("id");
  if (error?.code === "23505") return { erreur: "Cet INE est déjà utilisé par un autre compte." };
  if (error || !data?.length) return { erreur: "Correction impossible : ce compte n'a peut-être pas de profil élève." };
  revalidatePath("/moderation/comptes");
  return {};
}

export async function supprimerCompte(userId: string): Promise<Resultat> {
  const a = await administrateur();
  if (!a) return { erreur: "Réservé aux administrateurs." };
  if (!UUID.test(userId)) return { erreur: "Compte introuvable." };
  if (userId === a.moi) return { erreur: "Vous ne pouvez pas supprimer votre propre compte." };
  const admin = createAdminClient();
  const { data: role } = await admin.from("roles").select("role").eq("user_id", userId).maybeSingle();
  if (role?.role === "administrateur") return { erreur: "Retirez d'abord son rôle d'administrateur." };

  // Fichiers d'abord (publics ou en quarantaine), puis le compte : la base supprime
  // ensuite ses documents, son profil, son INE, ses signalements (cascade).
  const { data: docs } = await admin.from("documents").select("fichier_chemin, corrige_chemin, apercu_chemin").eq("auteur_id", userId);
  for (const d of docs ?? []) await supprimerFichiers(d);
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { erreur: "La suppression du compte a échoué. Réessayez." };
  revalidatePath("/moderation/comptes");
  return {};
}
