"use server";
// Enregistre un signalement. Au 2e signalement d'élèves différents, la base masque
// le document ; le serveur déplace alors ses fichiers en quarantaine.
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mettreEnQuarantaine } from "@/lib/quarantaine";
import { MOTIFS } from "@/lib/signalements";

export type EtatSignalement = { erreur?: string; fait?: boolean };

export async function signalerDocument(_: EtatSignalement, formData: FormData): Promise<EtatSignalement> {
  const documentId = String(formData.get("document") ?? "");
  const motif = String(formData.get("motif") ?? "");
  const commentaire = String(formData.get("commentaire") ?? "").trim().slice(0, 500);
  if (!(motif in MOTIFS)) return { erreur: "Choisissez la raison du signalement." };
  if (motif === "autre" && !commentaire) return { erreur: "Précisez la raison en quelques mots." };

  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims?.sub) return { erreur: "Connectez-vous pour signaler un document." };

  const { error } = await supabase.from("signalements")
    .insert({ document_id: documentId, motif, commentaire: commentaire || null });
  if (error?.code === "23505") return { erreur: "Vous avez déjà signalé ce document. Merci !" };
  if (error?.code === "42501")
    return { erreur: "Signalement impossible : on ne peut pas signaler son propre document, et il faut un profil d'élève complet." };
  if (error) return { erreur: "Le signalement a échoué. Réessayez." };

  // Le document vient-il d'être masqué ? Alors ses fichiers quittent le bucket public.
  const admin = createAdminClient();
  const { data: doc } = await admin.from("documents")
    .select("statut, fichier_chemin, corrige_chemin, apercu_chemin").eq("id", documentId).single();
  if (doc?.statut === "masque") await mettreEnQuarantaine(doc);
  return { fait: true };
}
