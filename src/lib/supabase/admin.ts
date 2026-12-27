// Client Supabase administrateur : clé SECRÈTE, contourne toutes les règles RLS.
// Uniquement côté serveur (l'import de "server-only" fait échouer le build si ce
// fichier est importé dans du code envoyé au navigateur). Toujours revérifier les
// droits de l'utilisateur avant de s'en servir dans une action déclenchée par lui.
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
