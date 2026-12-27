import { Suspense } from "react";
import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import { PiedDePage } from "@/components/site/PiedDePage";
import { Barre, BarreDuBas } from "@/components/site/BarreDuBas";

// Police de la maquette. Variable (graisses 100 à 900), sous-ensemble latin
// (accents français inclus). Intégrée au site au build : aucune requête vers Google.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sujets CPGE",
  description:
    "Sujets de devoirs, concours blancs et exercices partagés par les élèves des CPGE du Burkina Faso.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <PiedDePage />
        {/* Sur une page à adresse variable (fiche d'un document), la rubrique en cours
            n'est connue qu'à la visite : la barre s'affiche d'abord sans surlignage. */}
        <Suspense fallback={<Barre actif={null} />}><BarreDuBas /></Suspense>
      </body>
    </html>
  );
}
