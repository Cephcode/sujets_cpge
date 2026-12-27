// Page d'attente du setup : sera remplacée par l'accueil de la maquette en phase 2.
import Link from "next/link";

export default function Accueil() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center p-6 text-[#12211B]">
      <h1 className="text-3xl font-bold text-[#0E5A3A]">Sujets CPGE</h1>
      <p className="mt-3 text-lg">
        Les sujets de devoirs, concours blancs et exercices des classes préparatoires du Burkina
        Faso, partagés par les élèves. Le site est en préparation.
      </p>
      <p className="mt-8">
        <Link href="/confidentialite" className="font-semibold text-[#0E5A3A] underline">
          Règles de confidentialité
        </Link>
      </p>
    </main>
  );
}
