// Page « introuvable », en français (remplace la page anglaise par défaut de Next.js).
import Link from "next/link";

export default function Introuvable() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 text-texte">
      <h1 className="text-[28px] font-bold text-vert">Page introuvable</h1>
      <p className="leading-relaxed">
        Ce document n&apos;existe pas ou n&apos;est plus en ligne. Il a peut-être été retiré par les modérateurs.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Link href="/parcourir" className="rounded-lg bg-vert px-5 py-3 font-semibold text-white">Parcourir les sujets</Link>
        <Link href="/" className="rounded-lg bg-vert-pale px-5 py-3 font-semibold text-vert">Accueil</Link>
      </div>
    </main>
  );
}
