// Page d'attente : sera remplacée par l'accueil de la maquette (phase 2, étape 14).
import { Suspense } from "react";
import Link from "next/link";
import { EtatConnexion } from "@/components/auth/EtatConnexion";

export default function Accueil() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center p-6 text-texte">
      <h1 className="text-3xl font-bold text-vert">Sujets CPGE</h1>
      <p className="mt-3 text-lg">
        Les sujets de devoirs, concours blancs et exercices des classes préparatoires du Burkina
        Faso, partagés par les élèves. Le site est en préparation.
      </p>
      <p className="mt-6">
        <Link href="/parcourir" className="inline-flex rounded-lg border border-vert px-5 py-3 font-semibold text-vert">
          Parcourir les sujets
        </Link>
      </p>
      <div className="mt-6 min-h-12">
        <Suspense fallback={null}>
          <EtatConnexion />
        </Suspense>
      </div>
      <p className="mt-8">
        <Link href="/confidentialite" className="font-semibold text-vert underline">
          Règles de confidentialité
        </Link>
      </p>
    </main>
  );
}
