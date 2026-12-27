"use client";
// Barre de navigation fixe en bas de l'écran (téléphone et tablette, cachée sur
// ordinateur). Présente sur toutes les pages sauf la connexion et l'inscription,
// qui occupent tout l'écran. La rubrique en cours est en vert.
import Link from "next/link";
import { usePathname } from "next/navigation";

type Rubrique = "accueil" | "parcourir" | "publier" | "espace" | null;

const trait = (d: string) => (
  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export function Barre({ actif }: { actif: Rubrique }) {
  const style = (r: Rubrique) =>
    `flex h-[62px] flex-1 flex-col items-center justify-center gap-1 text-xs ${actif === r ? "font-semibold text-vert" : "font-medium text-texte-doux"}`;
  const courant = (r: Rubrique) => (actif === r ? ("page" as const) : undefined);
  return (
    <nav aria-label="Navigation principale" className="barre-du-bas fixed inset-x-0 bottom-0 z-10 flex border-t border-bordure bg-white px-2 pb-3 lg:hidden">
      <Link href="/" aria-current={courant("accueil")} className={style("accueil")}>{trait("M4 11 12 4l8 7v9H4z")}Accueil</Link>
      <Link href="/parcourir" aria-current={courant("parcourir")} className={style("parcourir")}>
        {trait("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5")}Parcourir
      </Link>
      <Link href="/publier" aria-current={courant("publier")} className={`${style("publier")} gap-[3px] font-semibold text-texte`}>
        <span className="flex h-7 w-[46px] items-center justify-center rounded-lg bg-jaune">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        Publier
      </Link>
      <Link href="/mon-espace" aria-current={courant("espace")} className={style("espace")}>
        {trait("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6")}Mon espace
      </Link>
    </nav>
  );
}

export function BarreDuBas() {
  const chemin = usePathname();
  if (/^\/(connexion|inscription|auth)(\/|$)/.test(chemin)) return null;
  const actif: Rubrique =
    chemin === "/" ? "accueil"
      : /^\/(parcourir|documents)(\/|$)/.test(chemin) ? "parcourir"
        : /^\/publier(\/|$)/.test(chemin) ? "publier"
          : /^\/(mon-espace|profil)(\/|$)/.test(chemin) ? "espace"
            : null;
  return <Barre actif={actif} />;
}
