// Bandeau vert foncé des écrans de connexion et d'inscription (maquette MobileInscription).
import Link from "next/link";
import { Logo } from "@/components/Logo";

export function EnteteAuth({ titre, sousTitre }: { titre: string; sousTitre: string }) {
  return (
    <section className="bg-vert-fonce px-4 pt-1.5 pb-7 text-white">
      <div className="mx-auto max-w-md">
        <Link href="/" aria-label="Retour à l'accueil" className="-ml-2.5 flex h-11 w-11 items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </Link>
        <div className="pt-4 pb-8">
          <Logo taille={64} />
        </div>
        <h1 className="mb-2 text-[28px] leading-tight font-bold tracking-tight">{titre}</h1>
        <p className="text-base leading-normal text-texte-sur-fonce">{sousTitre}</p>
      </div>
    </section>
  );
}
