// Confirmation après publication. (La fiche du document et « Mon espace »
// arriveront aux étapes 9 et 10.)
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Document publié | Sujets CPGE" };

export default function Merci() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 text-texte">
      <h1 className="text-[28px] font-bold text-vert">Merci, votre document est en ligne</h1>
      <p className="leading-relaxed">
        Il est déjà visible par les élèves. Les modérateurs le vérifieront dans la semaine.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Link href="/publier" className="rounded-lg bg-vert px-5 py-3 font-semibold text-white">Publier un autre document</Link>
        <Link href="/mon-espace" className="rounded-lg bg-vert-pale px-5 py-3 font-semibold text-vert">Mon espace</Link>
      </div>
    </main>
  );
}
