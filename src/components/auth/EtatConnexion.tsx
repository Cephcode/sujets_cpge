// Petit bloc « connecté / se connecter », lu côté serveur à chaque visite.
// À placer dans un <Suspense> : le reste de la page reste statique.
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { deconnexion } from "@/app/(auth)/actions";

export async function EtatConnexion() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;

  if (!data?.claims?.sub) {
    return (
      <div className="flex flex-wrap gap-3">
        <Link href="/connexion" className="rounded-lg bg-vert px-5 py-3 font-semibold text-white">
          Se connecter
        </Link>
        <Link href="/inscription" className="rounded-lg bg-vert-pale px-5 py-3 font-semibold text-vert">
          Créer un compte
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-texte-doux">
        Connecté{email ? ` : ${email}` : ""}
      </span>
      <form action={deconnexion}>
        <button type="submit" className="rounded-lg bg-vert-pale px-5 py-3 font-semibold text-vert">
          Se déconnecter
        </button>
      </form>
    </div>
  );
}
