// Client Supabase pour le navigateur (composants client). Clé publique uniquement :
// les droits sont limités par les règles RLS. La session est gardée dans des cookies,
// ce qui permet au serveur de la lire aussi.
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
