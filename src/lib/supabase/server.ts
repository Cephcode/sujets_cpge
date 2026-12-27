// Client Supabase pour le serveur (composants serveur, actions serveur, routes).
// Agit au nom de l'utilisateur connecté (cookies de session), avec la clé publique :
// les règles RLS s'appliquent. Un nouveau client par requête, jamais partagé.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Appelé depuis un composant serveur, qui ne peut pas écrire de cookie :
            // sans conséquence, car src/proxy.ts rafraîchit la session à chaque navigation.
          }
        },
      },
    },
  );
}
