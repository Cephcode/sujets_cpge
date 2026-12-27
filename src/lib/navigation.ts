// Utilitaires de navigation côté serveur.
import "server-only";
import { headers } from "next/headers";

// Adresse du site telle que l'élève la voit (localhost, aperçu Vercel ou production).
// Sert à construire l'adresse de retour de Google ; Supabase n'accepte de toute façon
// que les adresses de sa liste « Redirect URLs ».
export async function origineDuSite(): Promise<string> {
  const h = await headers();
  const hote = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocole = h.get("x-forwarded-proto") ?? (hote.startsWith("localhost") ? "http" : "https");
  return `${protocole}://${hote}`;
}

// N'accepte qu'un chemin interne au site (« /profil »), jamais une adresse externe :
// empêche un lien piégé de renvoyer l'élève vers un autre site après la connexion.
export function cheminInterne(valeur: unknown, parDefaut = "/"): string {
  if (typeof valeur !== "string") return parDefaut;
  if (!valeur.startsWith("/") || valeur.startsWith("//") || valeur.includes("\\")) return parDefaut;
  return valeur;
}
