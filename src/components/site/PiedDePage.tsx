// Pied de page de toutes les pages (maquette Accueil), aéré sur téléphone.
import Link from "next/link";
import { Logo } from "@/components/Logo";

const LIENS = [
  { href: "/parcourir", libelle: "Parcourir" },
  { href: "/charte", libelle: "Charte d'utilisation" },
  { href: "/charte#signaler", libelle: "Signaler un contenu" },
  { href: "/confidentialite", libelle: "Confidentialité" },
];

export function PiedDePage() {
  return (
    <footer className="bg-vert-fonce text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-6 pt-16 pb-12 lg:gap-10 lg:px-4 lg:pt-12 lg:pb-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3">
            <h2 className="text-[26px] leading-tight font-bold tracking-tight">Vous avez un sujet que le site n&apos;a pas ?</h2>
            <span className="text-[17px] leading-relaxed text-texte-sur-fonce">Créez un compte avec votre INE et partagez-le.</span>
          </div>
          <Link href="/publier" className="flex h-[52px] items-center self-start rounded-lg bg-jaune px-6 text-[17px] font-semibold text-texte lg:self-auto">
            Publier un document
          </Link>
        </div>

        <div className="flex flex-col gap-10 border-t border-white/20 pt-10 text-[15px] leading-relaxed text-texte-sur-fonce lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-10 lg:gap-y-6 lg:pt-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-10">
            <Link href="/" aria-label="Sujets CPGE, accueil" className="self-start"><Logo taille={56} /></Link>
            <span>Bureau des classes préparatoires<br />École polytechnique de Ouagadougou</span>
          </div>
          <nav aria-label="Liens du pied de page" className="grid grid-cols-2 gap-x-6 gap-y-1 lg:flex lg:flex-wrap lg:gap-x-6">
            {LIENS.map((l) => (
              <Link key={l.href} href={l.href} className="flex min-h-11 items-center text-white">{l.libelle}</Link>
            ))}
            <a href="mailto:sujets.cpge.bf@gmail.com" className="flex min-h-11 items-center text-white">Contact</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
