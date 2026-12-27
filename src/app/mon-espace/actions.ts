"use server";
// Actions de « Mon espace » : supprimer ou modifier ses documents, modifier son profil.
// Toutes passent par la session de l'élève : les règles RLS s'appliquent.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { verifierAnnee } from "@/lib/annee";
import { supprimerFichiers } from "@/lib/quarantaine";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TYPES = ["concours_blanc", "ds", "dm", "interrogation"];

// Supprime un document de l'élève, puis ses fichiers (sujet, corrigé, vignette) :
// un document supprimé ne doit plus être accessible par son lien.
export async function supprimerDocument(id: string): Promise<{ erreur?: string }> {
  if (!UUID.test(id)) return { erreur: "Document introuvable." };
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  const moi = session?.claims?.sub;
  if (!moi) return { erreur: "Votre session a expiré. Reconnectez-vous." };

  const { data: doc } = await supabase.from("documents")
    .select("statut, fichier_chemin, corrige_chemin, apercu_chemin").eq("id", id).eq("auteur_id", moi).maybeSingle();
  if (!doc) return { erreur: "Document introuvable." };

  const { data: supprime, error } = await supabase.from("documents").delete().eq("id", id).eq("auteur_id", moi).select("id");
  if (error || !supprime?.length) return { erreur: "La suppression a échoué. Réessayez." };

  if (doc.statut === "masque") {
    // Fichiers en quarantaine (bucket privé) : seul le serveur peut les supprimer.
    // La propriété du document a été vérifiée ci-dessus.
    await supprimerFichiers(doc);
  } else {
    const fichiers = [doc.fichier_chemin, doc.corrige_chemin].filter(Boolean) as string[];
    await supabase.storage.from("documents").remove(fichiers);
    if (doc.apercu_chemin) await supabase.storage.from("apercus").remove([doc.apercu_chemin]);
  }
  return {};
}

export type EtatModification = { erreur?: string };

export async function modifierDocument(_: EtatModification, formData: FormData): Promise<EtatModification> {
  const id = String(formData.get("id") ?? "");
  const titre = String(formData.get("titre") ?? "").trim();
  const cpge = String(formData.get("cpge") ?? "");
  const filiere = String(formData.get("filiere") ?? "");
  const matiere = String(formData.get("matiere") ?? "");
  const typeEpreuve = String(formData.get("type_epreuve") ?? "");
  const chapitre = String(formData.get("chapitre") ?? "");
  const annee = String(formData.get("annee") ?? "").trim();

  if (!UUID.test(id)) return { erreur: "Document introuvable." };
  if (titre.length < 3 || titre.length > 160) return { erreur: "Le titre doit faire entre 3 et 160 caractères." };
  const erreurAnnee = verifierAnnee(annee);
  if (erreurAnnee) return { erreur: erreurAnnee };

  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("genre").eq("id", id).maybeSingle();
  if (!doc) return { erreur: "Document introuvable." };
  if (doc.genre === "sujet" && !TYPES.includes(typeEpreuve)) return { erreur: "Choisissez le type d'épreuve." };
  if (doc.genre === "exercice" && !UUID.test(chapitre)) return { erreur: "Choisissez ou créez le chapitre." };

  const { data, error } = await supabase.from("documents").update({
    titre, cpge_id: cpge, filiere_id: filiere, matiere_id: matiere, annee_scolaire: annee,
    ...(doc.genre === "sujet" ? { type_epreuve: typeEpreuve } : { chapitre_id: chapitre }),
  }).eq("id", id).select("id");

  if (error?.code === "23503") return { erreur: "Cette filière n'existe pas dans cette CPGE." };
  if (error || !data?.length) return { erreur: "Modification impossible : ce document a peut-être été retiré." };
  redirect("/mon-espace?modifie=1");
}

export type EtatProfilModifie = { erreur?: string };

export async function modifierProfil(_: EtatProfilModifie, formData: FormData): Promise<EtatProfilModifie> {
  const nom = String(formData.get("nom") ?? "").trim();
  const prenom = String(formData.get("prenom") ?? "").trim();
  const cpge = String(formData.get("cpge") ?? "");
  const filiere = String(formData.get("filiere") ?? "");
  if (!nom || !prenom || nom.length > 80 || prenom.length > 80) return { erreur: "Renseignez votre nom et votre prénom." };

  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  const moi = session?.claims?.sub;
  if (!moi) return { erreur: "Votre session a expiré. Reconnectez-vous." };
  // L'INE n'est pas modifiable ici : seul un administrateur peut le corriger.
  const { data, error } = await supabase.from("profils")
    .update({ nom, prenom, cpge_id: cpge, filiere_id: filiere }).eq("id", moi).select("id");
  if (error?.code === "23503") return { erreur: "Cette filière n'existe pas dans cette CPGE." };
  if (error || !data?.length) return { erreur: "La modification a échoué. Réessayez." };
  redirect("/mon-espace?profil=1");
}
