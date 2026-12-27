"use server";
// Actions serveur de connexion, d'inscription et de déconnexion.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cheminInterne, origineDuSite } from "@/lib/navigation";
import { destinationApresConnexion } from "@/lib/compte";

export type EtatFormulaire = { erreur?: string; email?: string };

// Messages en français pour les codes d'erreur de Supabase Auth.
function messageErreur(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "Adresse e-mail ou mot de passe incorrect. Si vous vous êtes inscrit avec Google, utilisez le bouton « Continuer avec Google ».";
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cette adresse. Connectez-vous.";
    case "weak_password":
      return "Mot de passe trop court : 8 caractères minimum.";
    case "email_address_invalid":
    case "validation_failed":
      return "Adresse e-mail invalide.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Trop de tentatives. Réessayez dans quelques minutes.";
    case "signup_disabled":
      return "Les inscriptions sont fermées pour le moment.";
    default:
      return "Une erreur est survenue. Vérifiez votre connexion et réessayez.";
  }
}

function lireChamps(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    motDePasse: String(formData.get("mot_de_passe") ?? ""),
    suivant: cheminInterne(formData.get("suivant")),
  };
}

export async function connexionEmail(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const { email, motDePasse, suivant } = lireChamps(formData);
  if (!email || !motDePasse) return { erreur: "Renseignez votre adresse e-mail et votre mot de passe.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
  if (error) return { erreur: messageErreur(error.code), email };
  redirect(await destinationApresConnexion(supabase, suivant));
}

export async function inscriptionEmail(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const { email, motDePasse, suivant } = lireChamps(formData);
  if (!email) return { erreur: "Renseignez votre adresse e-mail.", email };
  if (motDePasse.length < 8) return { erreur: messageErreur("weak_password"), email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password: motDePasse });
  if (error) return { erreur: messageErreur(error.code), email };
  // La confirmation de l'adresse est désactivée : la session est ouverte tout de suite.
  if (!data.session) return { erreur: messageErreur(undefined), email };
  // Nouveau compte : étape 2 de l'inscription (profil élève).
  redirect(suivant === "/" ? "/profil" : `/profil?suivant=${encodeURIComponent(suivant)}`);
}

export async function connexionGoogle(formData: FormData) {
  const suivant = cheminInterne(formData.get("suivant"));
  const origine = await origineDuSite();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origine}/auth/callback?suivant=${encodeURIComponent(suivant)}` },
  });
  if (error || !data.url) redirect("/connexion?erreur=google");
  redirect(data.url);
}

export async function deconnexion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
