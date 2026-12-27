"use server";
// Décisions des modérateurs. Chaque action revérifie le rôle avant d'agir.
// Retirer = tout supprimer (décision du 27/12/2026) : la fiche et ses fichiers.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { roleConnecte } from "@/lib/moderation";
import { sortirDeQuarantaine, supprimerFichiers } from "@/lib/quarantaine";

type Resultat = { erreur?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function moderateur() {
  const supabase = await createClient();
  const r = await roleConnecte(supabase);
  return r ? { supabase, ...r } : null;
}
const fichiersDe = "fichier_chemin, corrige_chemin, apercu_chemin";

export async function validerDocument(id: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  if (!UUID.test(id)) return { erreur: "Document introuvable." };
  const { data, error } = await m.supabase.from("documents").update({ statut: "valide" }).eq("id", id).eq("statut", "publie").select("id");
  if (error || !data?.length) return { erreur: "Validation impossible : le document a peut-être déjà été traité." };
  await m.supabase.from("signalements").update({ traite: true }).eq("document_id", id);
  revalidatePath("/moderation");
  return {};
}

export async function restaurerDocument(id: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  if (!UUID.test(id)) return { erreur: "Document introuvable." };
  const { data: doc } = await m.supabase.from("documents").select(fichiersDe).eq("id", id).eq("statut", "masque").maybeSingle();
  if (!doc) return { erreur: "Ce document n'est plus en attente." };
  // Fichiers d'abord : le document ne redevient visible qu'avec ses fichiers en place.
  await sortirDeQuarantaine(doc);
  await m.supabase.from("signalements").update({ traite: true }).eq("document_id", id);
  const { error } = await m.supabase.from("documents").update({ statut: "valide" }).eq("id", id);
  if (error) return { erreur: "La restauration a échoué. Réessayez." };
  revalidatePath("/moderation");
  return {};
}

export async function retirerDocument(id: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  if (!UUID.test(id)) return { erreur: "Document introuvable." };
  const { data: doc } = await m.supabase.from("documents").select(fichiersDe).eq("id", id).maybeSingle();
  if (!doc) return { erreur: "Document introuvable." };
  const { data, error } = await m.supabase.from("documents").delete().eq("id", id).select("id");
  if (error || !data?.length) return { erreur: "Le retrait a échoué. Réessayez." };
  await supprimerFichiers(doc); // public ou quarantaine
  revalidatePath("/moderation");
  return {};
}

export async function verifierChapitre(id: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  const { error } = await m.supabase.from("chapitres").update({ verifie: true }).eq("id", id);
  if (error) return { erreur: "Action impossible. Réessayez." };
  revalidatePath("/moderation");
  return {};
}

export async function renommerChapitre(id: string, nom: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  const propre = nom.trim().replace(/\s+/g, " ");
  if (propre.length < 3 || propre.length > 80) return { erreur: "Le nom doit faire entre 3 et 80 caractères." };
  const { error } = await m.supabase.from("chapitres").update({ nom: propre, verifie: true }).eq("id", id);
  if (error?.code === "23505") return { erreur: "Un chapitre porte déjà ce nom : fusionnez plutôt les deux." };
  if (error) return { erreur: "Renommage impossible. Réessayez." };
  revalidatePath("/moderation");
  return {};
}

export async function fusionnerChapitres(source: string, cible: string): Promise<Resultat> {
  const m = await moderateur();
  if (!m) return { erreur: "Réservé aux modérateurs." };
  const { error } = await m.supabase.rpc("fusionner_chapitres", { p_source: source, p_cible: cible });
  if (error) return { erreur: error.message.includes("même matière") ? error.message : "Fusion impossible. Réessayez." };
  revalidatePath("/moderation");
  return {};
}
