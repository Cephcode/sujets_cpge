"use server";
// Étape 2 de l'inscription : enregistre le profil élève et l'INE (ensemble).
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cheminInterne } from "@/lib/navigation";

export type EtatProfil = {
  erreur?: string;
  valeurs?: { cpge?: string; filiere?: string; nom?: string; prenom?: string; ine?: string };
};

export async function enregistrerProfil(_: EtatProfil, formData: FormData): Promise<EtatProfil> {
  const valeurs = {
    cpge: String(formData.get("cpge") ?? ""),
    filiere: String(formData.get("filiere") ?? ""),
    nom: String(formData.get("nom") ?? "").trim(),
    prenom: String(formData.get("prenom") ?? "").trim(),
    ine: String(formData.get("ine") ?? "").replace(/\s/g, "").toUpperCase(),
  };
  const charte = formData.get("charte") === "on";
  const suivant = cheminInterne(formData.get("suivant"));

  // Contrôles avant d'appeler la base (la base revérifie tout).
  if (!valeurs.cpge) return { erreur: "Choisissez votre CPGE.", valeurs };
  if (!valeurs.filiere) return { erreur: "Choisissez votre filière.", valeurs };
  if (!valeurs.nom || !valeurs.prenom) return { erreur: "Renseignez votre nom et votre prénom.", valeurs };
  if (!/^N[0-9]{11}$/.test(valeurs.ine))
    return { erreur: "L'INE commence par la lettre N, suivie de 11 chiffres.", valeurs };
  if (!charte) return { erreur: "Vous devez accepter la charte d'utilisation.", valeurs };

  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims?.sub) redirect("/connexion?suivant=/profil");

  const { error } = await supabase.rpc("enregistrer_profil", {
    p_cpge: valeurs.cpge,
    p_filiere: valeurs.filiere,
    p_nom: valeurs.nom,
    p_prenom: valeurs.prenom,
    p_ine: valeurs.ine,
    p_charte: true,
  });

  if (error) {
    const contrainte = `${error.message} ${error.details ?? ""}`;
    if (error.code === "23505" && contrainte.includes("profils_prives_ine_key"))
      return {
        erreur:
          "Cet INE est déjà utilisé par un autre compte. S'il s'agit bien du vôtre, contactez un administrateur.",
        valeurs,
      };
    if (error.code === "23505") return { erreur: "Votre profil est déjà enregistré.", valeurs };
    if (error.code === "23503") return { erreur: "Cette filière n'existe pas dans cette CPGE.", valeurs };
    if (error.code === "23514") return { erreur: "Vérifiez les informations saisies.", valeurs };
    return { erreur: "Une erreur est survenue. Vérifiez votre connexion et réessayez.", valeurs };
  }
  redirect(suivant);
}
