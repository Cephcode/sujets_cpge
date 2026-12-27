// Rafraîchit la session Supabase à chaque navigation (appelé par src/proxy.ts).
// Les cookies renouvelés sont écrits sur la requête (pour les composants serveur)
// et sur la réponse (pour le navigateur), avec les en-têtes anti-cache fournis par
// Supabase : une réponse qui pose un cookie de session ne doit jamais être mise en
// cache par un CDN, sinon la session d'un élève pourrait être servie à un autre.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // Nouveau client à chaque requête, jamais dans une variable globale.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // IMPORTANT : aucun code entre createServerClient et getClaims(), sinon des
  // élèves pourraient être déconnectés au hasard. getClaims() vérifie le jeton et
  // le renouvelle s'il arrive à expiration.
  await supabase.auth.getClaims();

  // Les redirections vers la page de connexion (pages réservées aux comptes)
  // seront ajoutées en phase 2, étapes 4 et 5. Si une autre réponse doit être
  // renvoyée, y recopier les cookies et les en-têtes de supabaseResponse.
  return supabaseResponse;
}
