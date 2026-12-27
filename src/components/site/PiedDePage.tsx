// Pied de page de toutes les pages (maquette Accueil).
import Link from "next/link";
import { Logo } from "@/components/Logo";

export function PiedDePage() {
  return (
    <footer className="bg-vert-fonce text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pt-12 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-[26px] leading-tight font-bold tracking-tight">Vous avez un sujet que le site n&apos;a pas ?</h2>
            <span className="text-[17px] leading-normal text-texte-sur-fonce">Créez un compte avec votre INE et partagez-le.</span>
          </div>
          <Link href="/publier" className="flex h-[52px] items-center rounded-lg bg-jaune px-6 text-[17px] font-semibold text-texte">
            Publier un document
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-white/20 pt-8 text-[15px] leading-normal text-texte-sur-fonce">
          <Link href="/" aria-label="Sujets CPGE, accueil"><Logo taille={56} /></Link>
          <span className="flex-[1_1_320px]">Bureau des classes préparatoires<br />École polytechnique de Ouagadougou</span>
          <span className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/parcourir" className="text-white">Parcourir</Link>
            <Link href="/charte" className="text-white">Charte d&apos;utilisation</Link>
            <Link href="/charte#signaler" className="text-white">Signaler un contenu</Link>
            <Link href="/confidentialite" className="text-white">Confidentialité</Link>
            <a href="mailto:sujets.cpge.bf@gmail.com" className="text-white">Contact</a>
            <span>Photo : Inoova Studio</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
