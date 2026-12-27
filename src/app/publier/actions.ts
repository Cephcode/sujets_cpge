"use server";
// Enregistre un document après l'envoi de ses fichiers (déjà dans le bucket,
// envoyés directement par le navigateur). Vérifie que ce sont de vrais PDF.
import { createClient } from "@/lib/supabase/server";
import { verifierAnnee } from "@/lib/annee";

export type DonneesDocument = {
  genre: "sujet" | "exercice";
  titre: string;
  cpge: string;
  filiere: string;
  matiere: string;
  typeEpreuve?: string;
  chapitre?: string;
  annee: string;
  fichier: { chemin: string; taille: number; pages: number };
  corrige?: { chemin: string; taille: number };
  charte: boolean;
};

const CHEMIN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;
const TYPES = ["concours_blanc", "ds", "dm", "interrogation"];

// Le type déclaré par le navigateur ne suffit pas : on lit les 5 premiers octets
// du fichier (bucket public) et on exige la signature « %PDF- ».
async function estUnPdf(chemin: string): Promise<boolean> {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/documents/${chemin}`;
  try {
    const r = await fetch(url, { headers: { Range: "bytes=0-4" }, cache: "no-store" });
    if (!r.ok) return false;
    return new TextDecoder().decode(await r.arrayBuffer()).startsWith("%PDF-");
  } catch {
    return false;
  }
}

export async function enregistrerDocument(d: DonneesDocument): Promise<{ id?: string; erreur?: string }> {
  const titre = (d.titre ?? "").trim();
  if (titre.length < 3 || titre.length > 160) return { erreur: "Le titre doit faire entre 3 et 160 caractères." };
  if (d.genre !== "sujet" && d.genre !== "exercice") return { erreur: "Choisissez sujet complet ou exercice." };
  if (d.genre === "sujet" && !TYPES.includes(d.typeEpreuve ?? "")) return { erreur: "Choisissez le type d'épreuve." };
  if (d.genre === "exercice" && !d.chapitre) return { erreur: "Choisissez ou créez le chapitre." };
  const erreurAnnee = verifierAnnee(d.annee ?? "");
  if (erreurAnnee) return { erreur: erreurAnnee };
  if (!d.charte) return { erreur: "Vous devez accepter la charte d'utilisation." };
  if (!CHEMIN.test(d.fichier?.chemin ?? "") || (d.corrige && !CHEMIN.test(d.corrige.chemin)))
    return { erreur: "Fichier invalide. Recommencez l'envoi." };

  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims?.sub) return { erreur: "Votre session a expiré. Reconnectez-vous." };

  const verifs = await Promise.all([estUnPdf(d.fichier.chemin), d.corrige ? estUnPdf(d.corrige.chemin) : true]);
  if (!verifs.every(Boolean)) return { erreur: "Le fichier envoyé n'est pas un PDF valide." };

  const { data, error } = await supabase
    .from("documents")
    .insert({
      genre: d.genre,
      titre,
      cpge_id: d.cpge,
      filiere_id: d.filiere,
      matiere_id: d.matiere,
      type_epreuve: d.genre === "sujet" ? d.typeEpreuve : null,
      chapitre_id: d.genre === "exercice" ? d.chapitre : null,
      annee_scolaire: d.annee,
      fichier_chemin: d.fichier.chemin,
      fichier_taille: d.fichier.taille,
      fichier_pages: d.fichier.pages,
      corrige_chemin: d.corrige?.chemin ?? null,
      corrige_taille: d.corrige?.taille ?? null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23503") return { erreur: "Cette filière n'existe pas dans cette CPGE." };
    if (error.code === "42501") return { erreur: "Publication refusée : vérifiez que votre profil est complet." };
    return { erreur: "L'enregistrement a échoué. Réessayez." };
  }
  return { id: data.id };
}
