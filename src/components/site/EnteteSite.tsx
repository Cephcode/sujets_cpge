// En-tête du site (maquette Parcourir) : logo, recherche, connexion, Publier.
// La recherche est un simple formulaire (GET /parcourir?q=…) : aucun JavaScript.
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import { compterAttente, roleConnecte } from "@/lib/moderation";

async function LienCompte() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    const role = await roleConnecte(supabase);
    const attente = role ? (await compterAttente(supabase)).total : 0;
    return (
      <>
        {role && (
          <Link href="/moderation" className="flex h-10 items-center gap-1.5 px-2 text-sm font-medium">
            Modération
            {attente > 0 && <span className="rounded-full bg-jaune px-2 text-xs text-sur-jaune">{attente}</span>}
          </Link>
        )}
        <Link href="/mon-espace" className="flex h-10 items-center px-2 text-sm font-medium">Mon espace</Link>
      </>
    );
  }
  return (
    <Link href="/connexion" className="hidden h-10 items-center px-3.5 text-sm font-medium sm:flex">
      Se connecter
    </Link>
  );
}

export function EnteteSite({ recherche = "" }: { recherche?: string }) {
  return (
    <header className="border-b border-bordure bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:h-[76px] sm:flex-nowrap sm:gap-6 sm:py-0">
        <Link href="/" aria-label="Sujets CPGE, accueil" className="flex-none">
          <Logo couleur="#0E5A3A" taille={38} />
        </Link>
        <form action="/parcourir" role="search" className="order-last flex h-[42px] w-full items-center gap-2 rounded-lg border border-bordure bg-fond-depot px-3 sm:order-none sm:max-w-md sm:flex-1">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" aria-hidden="true" className="flex-none text-texte-doux">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <label className="sr-only" htmlFor="recherche">Rechercher un sujet</label>
          <input id="recherche" type="search" name="q" defaultValue={recherche} placeholder="Rechercher un sujet, un chapitre…"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        </form>
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={null}><LienCompte /></Suspense>
          <Link href="/publier" className="flex h-10 items-center gap-2 rounded-lg bg-vert px-4 text-sm font-semibold text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
              strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Publier
          </Link>
        </div>
      </div>
    </header>
  );
}
