// Retour de Google (flux PKCE) : Supabase renvoie ici avec un code à usage unique,
// échangé contre une session (cookies). Puis redirection vers la page demandée.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cheminInterne } from "@/lib/navigation";
import { destinationApresConnexion } from "@/lib/compte";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const suivant = cheminInterne(searchParams.get("suivant"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const destination = await destinationApresConnexion(supabase, suivant);
      return NextResponse.redirect(new URL(destination, origin));
    }
  }
  // Code absent, expiré ou refus de l'élève sur l'écran de Google.
  return NextResponse.redirect(new URL("/connexion?erreur=google", origin));
}
