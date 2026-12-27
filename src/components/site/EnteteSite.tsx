// En-tête du site (maquette Parcourir) : logo, recherche, connexion, Publier.
// La recherche est un simple formulaire (GET /parcourir?q=…) : aucun JavaScript.
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import { compterAttente, roleConnecte } from "@/lib/moderation";

// Boutons de compte : contour vert sur fond blanc, à côté du bouton plein « Publier ».
const BOUTON_COMPTE =
  "flex h-10 items-center gap-1.5 rounded-lg border-2 border-vert bg-white px-3 text-sm font-semibold text-vert hover:bg-vert-pale";
const icone = (d: string) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
    <path d={d} />
  </svg>
);
const PERSONNE = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6";

export async function LienCompte() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    const role = await roleConnecte(supabase);
    const attente = role ? (await compterAttente(supabase)).total : 0;
    return (
      <>
        {role && (
          <Link href="/moderation" className="flex h-10 items-center gap-1.5 rounded-lg bg-vert-pale px-3 text-sm font-semibold text-vert hover:bg-menthe">
            {/* Sous 360 px : le bouclier seul (le nom reste lu par les lecteurs d'écran). */}
            <span className="min-[360px]:hidden">{icone("M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z")}</span>
            <span className="max-[359px]:sr-only">Modération</span>
            {attente > 0 && <span className="rounded-full bg-jaune px-2 text-xs font-bold text-sur-jaune">{attente}</span>}
          </Link>
        )}
        {/* Sur téléphone, un modérateur n'a que l'icône (place limitée) ; le nom reste lu par les lecteurs d'écran. */}
        <Link href="/mon-espace" className={BOUTON_COMPTE}>
          {icone(PERSONNE)}<span className={role ? "sr-only sm:not-sr-only" : ""}>Mon espace</span>
        </Link>
      </>
    );
  }
  return (
    <Link href="/connexion" className={BOUTON_COMPTE}>
      {icone("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4")}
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
          {/* Sur téléphone et tablette, « Publier » est dans la barre du bas. */}
          <Link href="/publier" className="hidden h-10 items-center gap-2 rounded-lg bg-vert px-4 text-sm lg:flex font-semibold text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
              strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Publier
          </Link>
        </div>
      </div>
    </header>
  );
}
