import type { Metadata } from "next";
import { EcranAuth } from "@/components/auth/EcranAuth";

export const metadata: Metadata = { title: "Créer un compte | Sujets CPGE" };

export default function PageInscription({ searchParams }: PageProps<"/inscription">) {
  return <EcranAuth mode="inscription" parametres={searchParams} />;
}
