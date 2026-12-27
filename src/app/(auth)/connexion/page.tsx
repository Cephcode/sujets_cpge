import type { Metadata } from "next";
import { EcranAuth } from "@/components/auth/EcranAuth";

export const metadata: Metadata = { title: "Se connecter | Sujets CPGE" };

export default function PageConnexion({ searchParams }: PageProps<"/connexion">) {
  return <EcranAuth mode="connexion" parametres={searchParams} />;
}
