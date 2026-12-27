// Accueil (maquettes MobileAccueil et Main) : recherche, CPGE, matières, ajouts récents.
// Les parties statiques sont préparées à l'avance ; seules les parties qui dépendent
// de la session ou de la base sont calculées à chaque visite (dans des <Suspense>).
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LienCompte } from "@/components/site/EnteteSite";
import { TuilesMatieres } from "@/components/accueil/TuilesMatieres";
import { AnimationsAccueil } from "@/components/accueil/AnimationsAccueil";
import { Chargement } from "@/components/site/Chargement";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { referencesPubliques } from "@/lib/references-publiques";
import { TYPES_EPREUVE, nomTelechargement, urlTelechargement } from "@/lib/documents";

const CPGE = [
  { id: "menapln", nom: "MENAPLN" }, { id: "epo", nom: "EPO" },
  { id: "2ie", nom: "2iE" }, { id: "insup", nom: "INSUP La Salle" },
];
const COULEUR_MATIERE: Record<string, string> = {
  maths: "#0B3B2A", physique: "#157A4B", chimie: "#8CCBA3", si: "#F4C44E", info: "#157A4B", francais: "#0E5A3A", anglais: "#8CCBA3",
};

// Rappel discret pour un compte dont l'inscription n'est pas terminée.
async function RappelInscription() {
  const etat = await lireEtatCompte(await createClient());
  if (!etat.connecte || etat.profilComplet || etat.role) return null;
  return (
    <Link href="/profil" className="self-start rounded-lg bg-jaune px-4 py-2.5 text-[15px] font-semibold text-texte">
      Terminez votre inscription pour publier
    </Link>
  );
}

async function AjoutsRecents() {
  const supabase = await createClient();
  const [{ data }, { cpge, matieres }] = await Promise.all([supabase.from("documents")
    .select("id, genre, titre, cpge_id, matiere_id, type_epreuve, fichier_chemin")
    .in("statut", ["publie", "valide"]).order("cree_le", { ascending: false }).limit(6), referencesPubliques()]);
  const docs = data ?? [];
  if (!docs.length)
    return <p className="py-6 text-texte-doux">Aucun document pour l&apos;instant. <Link href="/publier" className="font-semibold text-vert">Publiez le premier !</Link></p>;
  return (
    <div data-anim="groupe" className="grid lg:grid-cols-2 lg:gap-x-14">
      {docs.map((d) => (
        <div key={d.id} className="flex items-center gap-4 border-b border-bordure py-3.5 lg:py-[18px]">
          <svg width="48" height="62" viewBox="0 0 48 62" fill="none" strokeLinecap="round" aria-hidden="true" className="flex-none">
            <rect x="0.5" y="0.5" width="47" height="61" fill="#FFFFFF" stroke="#C9D4CD" />
            <rect width="48" height="14" fill={COULEUR_MATIERE[d.matiere_id] ?? "#0B3B2A"} />
            <path d="M8 26H40M8 32H40M8 38H34M8 47H40M8 53H28" stroke="#B9C6BE" strokeWidth="2" />
          </svg>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Link href={`/documents/${d.id}`} className="text-base leading-snug font-semibold text-texte lg:text-[17px]">{d.titre}</Link>
            <span className="text-sm text-texte-doux lg:text-[15px]">
              {cpge?.find((c) => c.id === d.cpge_id)?.nom_court}, {matieres?.find((m) => m.id === d.matiere_id)?.nom.toLowerCase()},{" "}
              {d.genre === "sujet" ? (TYPES_EPREUVE[d.type_epreuve ?? ""] ?? "sujet").toLowerCase() : "exercice"}
            </span>
          </div>
          <a href={urlTelechargement(d.fichier_chemin, nomTelechargement(d.titre))} aria-label={`Télécharger : ${d.titre}`}
            className="flex h-[46px] w-[46px] flex-none items-center justify-center rounded-lg bg-vert-pale text-vert">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          </a>
        </div>
      ))}
    </div>
  );
}

const icone = (d: string) => (
  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Accueil() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-vert-pale lg:bg-white">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-6 px-4 lg:h-[84px]">
          <Link href="/" aria-label="Sujets CPGE, accueil"><Logo couleur="#0E5A3A" taille={40} /></Link>
          <nav aria-label="Navigation principale" className="hidden gap-8 font-medium lg:flex">
            <Link href="/parcourir?genre=sujet">Sujets complets</Link>
            <Link href="/parcourir?genre=exercice">Exercices par chapitre</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Suspense fallback={null}><LienCompte /></Suspense>
            <Link href="/publier" className="hidden h-11 items-center rounded-lg bg-vert px-5 font-semibold text-white lg:flex">Publier</Link>
          </div>
        </div>
      </header>

      <section className="bg-vert-pale lg:flex lg:items-stretch">
        <div className="flex flex-col gap-3 px-4 pt-5 pb-7 lg:flex-[1_1_560px] lg:justify-center lg:gap-5 lg:py-20 lg:pr-14 lg:pl-[max(1rem,calc((100vw-72rem)/2+1rem))]">
          <h1 className="entree max-w-3xl text-[33px] leading-[1.12] font-bold tracking-tight text-balance lg:text-[52px]">
            Les sujets de prépa du Burkina, partagés par les élèves.
          </h1>
          <p className="entree text-base leading-normal text-texte-moyen [--delai:90ms] lg:max-w-xl lg:text-lg">
            <span className="hidden lg:inline">Devoirs, concours blancs et exercices des quatre CPGE du pays. </span>
            Téléchargement libre, sans compte.
          </p>
          <form action="/parcourir" role="search" className="entree mt-2 flex [--delai:180ms] transition-shadow focus-within:shadow-[0_0_0_3px_#BFE3CB] max-w-xl overflow-hidden rounded-[10px] border border-bordure-champ bg-white">
            <label className="flex h-[54px] min-w-0 flex-1 items-center px-3.5 lg:h-[58px]">
              <span className="sr-only">Rechercher un sujet</span>
              <input type="search" name="q" placeholder="Un chapitre, une matière, un devoir" className="w-full bg-transparent text-base outline-none lg:text-[17px]" />
            </label>
            <button type="submit" aria-label="Rechercher" className="flex h-[54px] w-[58px] flex-none items-center justify-center bg-vert text-white lg:h-[58px] lg:w-auto lg:px-6 lg:font-semibold">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="lg:hidden"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <span className="hidden lg:inline">Rechercher</span>
            </button>
          </form>
          <Suspense fallback={null}><RappelInscription /></Suspense>
        </div>
        {/* Photo de la maquette (72 heures des CPGE, scène de 2iE), accord du bureau. */}
        <figure className="relative h-[226px] overflow-hidden bg-fond-photo lg:h-auto lg:min-h-[440px] lg:flex-[1_1_460px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- deux tailles WebP préparées à l'avance (srcset) */}
          <img
            src="/accueil/eleves-72h-cpge-800.webp"
            srcSet="/accueil/eleves-72h-cpge-800.webp 800w, /accueil/eleves-72h-cpge-1400.webp 1400w"
            sizes="(min-width: 1024px) 45vw, 100vw"
            width={1400}
            height={933}
            alt="Élèves des CPGE réunis sur la scène de 2iE lors des 72 heures des CPGE"
            decoding="async"
            data-anim="profondeur"
            className="entree-photo absolute inset-0 h-[115%] w-full object-cover object-top saturate-[0.9]"
          />
        </figure>
      </section>

      <section aria-label="Choisir son établissement" className="border-b border-bordure">
        <div data-anim="groupe" className="mx-auto grid max-w-6xl grid-cols-4 gap-1 px-3 py-5 lg:gap-0 lg:px-4 lg:py-0">
          {CPGE.map((c, i) => (
            <Link key={c.id} href={`/parcourir?cpge=${c.id}`}
              className={`flex min-w-0 flex-col items-center gap-2 lg:flex-row lg:justify-center lg:gap-4 lg:py-6 ${i ? "lg:border-l lg:border-bordure" : ""}`}>
              <span className="flex h-[46px] items-center lg:h-[60px]">
                <Image src={`/cpge/${c.id}.webp`} alt="" width={88} height={46} unoptimized className="h-auto max-h-[46px] w-auto max-w-[76px] object-contain lg:max-h-[60px] lg:max-w-[92px]" />
              </span>
              <span className="text-[13px] font-semibold lg:text-base">{c.id === "insup" ? <><span className="lg:hidden">INSUP</span><span className="hidden lg:inline">INSUP La Salle</span></> : c.nom}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl pt-4 lg:px-4 lg:pt-16">
        <h2 className="px-4 pb-3.5 text-2xl font-bold tracking-tight lg:px-0 lg:pb-6 lg:text-[30px]">Choisir une matière</h2>
        <TuilesMatieres />
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pt-9 pb-5 lg:pt-16 lg:pb-20">
        <div className="mb-1 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight lg:text-[30px]">Ajoutés récemment</h2>
          <Link href="/parcourir" className="font-semibold text-vert">Tout voir</Link>
        </div>
        <Chargement><AjoutsRecents /></Chargement>
      </section>

      <nav aria-label="Navigation principale" className="barre-du-bas fixed inset-x-0 bottom-0 z-10 flex border-t border-bordure bg-white px-2 pb-3 lg:hidden">
        <Link href="/" className="flex h-[62px] flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold text-vert">{icone("M4 11 12 4l8 7v9H4z")}Accueil</Link>
        <Link href="/parcourir" className="flex h-[62px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-texte-doux">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          Parcourir
        </Link>
        <Link href="/publier" className="flex h-[62px] flex-1 flex-col items-center justify-center gap-[3px] text-xs font-semibold text-texte">
          <span className="flex h-7 w-[46px] items-center justify-center rounded-lg bg-jaune">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          Publier
        </Link>
        <Link href="/mon-espace" className="flex h-[62px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-texte-doux">
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
          Mon espace
        </Link>
      </nav>
      <AnimationsAccueil />
    </div>
  );
}
