// Charte d'utilisation : page provisoire, le texte définitif sera rédigé à l'étape 14.
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Charte d'utilisation | Sujets CPGE" };

export default function Charte() {
  return (
    <main className="mx-auto w-full max-w-2xl p-6 pb-16 text-texte">
      <p>
        <Link href="/" className="text-vert underline">
          Sujets CPGE
        </Link>
      </p>
      <h1 className="mt-4 text-3xl font-bold text-vert">Charte d&apos;utilisation</h1>
      <p className="mt-4 leading-relaxed">
        La charte complète est en préparation. En attendant, en publiant sur Sujets CPGE, vous
        vous engagez à :
      </p>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
        <li>ne publier que des sujets, exercices et corrigés utiles aux élèves de CPGE ;</li>
        <li>masquer les noms, notes et informations personnelles figurant sur les copies ;</li>
        <li>vérifier que le document n&apos;est pas déjà en ligne ;</li>
        <li>ne rien publier de contraire à la loi ou irrespectueux.</li>
      </ul>
      <p className="mt-4 leading-relaxed">
        Un document qui ne respecte pas ces règles peut être retiré par les modérateurs.
      </p>
    </main>
  );
}
