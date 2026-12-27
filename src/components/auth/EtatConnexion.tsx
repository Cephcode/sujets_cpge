// Petit bloc « connecté / se connecter », lu côté serveur à chaque visite.
// À placer dans un <Suspense> : le reste de la page reste statique.
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { deconnexion } from "@/app/(auth)/actions";

export async function EtatConnexion() {
  const etat = await lireEtatCompte(await createClient());

  if (!etat.connecte) {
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

  const inscriptionInachevee = !etat.profilComplet && !etat.role;
  return (
    <div className="flex flex-col gap-3">
      {inscriptionInachevee && (
        <Link href="/profil" className="self-start rounded-lg bg-vert px-5 py-3 font-semibold text-white">
          Terminer mon inscription
        </Link>
      )}
      {etat.profilComplet && (
        <div className="flex flex-wrap gap-3">
          <Link href="/publier" className="rounded-lg bg-vert px-5 py-3 font-semibold text-white">
            Publier un document
          </Link>
          <Link href="/mon-espace" className="rounded-lg border border-vert px-5 py-3 font-semibold text-vert">
            Mon espace
          </Link>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-texte-doux">
          Connecté{etat.email ? ` : ${etat.email}` : ""}
          {etat.role === "administrateur" ? " (administrateur)" : etat.role === "moderateur" ? " (modérateur)" : ""}
        </span>
        <form action={deconnexion}>
          <button type="submit" className="rounded-lg bg-vert-pale px-5 py-3 font-semibold text-vert">
            Se déconnecter
          </button>
        </form>
      </div>
    </div>
  );
}
