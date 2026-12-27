// Utilitaires d'affichage des documents (serveur et navigateur).
export const TYPES_EPREUVE: Record<string, string> = {
  concours_blanc: "Concours blanc",
  ds: "Devoir surveillé",
  dm: "Devoir maison",
  interrogation: "Interrogation",
};

// Colonnes lisibles par tous (les visiteurs n'ont droit qu'à celles-ci).
export const COLONNES_PUBLIQUES =
  "id, genre, titre, cpge_id, filiere_id, matiere_id, type_epreuve, chapitre_id, annee_scolaire, " +
  "fichier_chemin, fichier_taille, fichier_pages, corrige_chemin, corrige_taille, apercu_chemin, statut, cree_le";

export type DocumentPublic = {
  id: string;
  genre: "sujet" | "exercice";
  titre: string;
  cpge_id: string;
  filiere_id: string;
  matiere_id: string;
  type_epreuve: string | null;
  chapitre_id: string | null;
  annee_scolaire: string;
  fichier_chemin: string;
  fichier_taille: number;
  fichier_pages: number | null;
  corrige_chemin: string | null;
  corrige_taille: number | null;
  apercu_chemin: string | null;
  statut: string;
  cree_le: string;
};

export const poids = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;

const base = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`;
export const urlFichier = (chemin: string) => `${base()}/documents/${chemin}`;
export const urlApercu = (chemin: string) => `${base()}/apercus/${chemin}`;

// Nom lisible du fichier téléchargé (« ds-n-4-electromagnetisme.pdf »).
export function nomTelechargement(titre: string, suffixe = ""): string {
  const slug = titre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "document";
  return `${slug}${suffixe}.pdf`;
}
// Supabase envoie le fichier « en téléchargement » avec ce nom (?download=).
export const urlTelechargement = (chemin: string, nom: string) =>
  `${urlFichier(chemin)}?download=${encodeURIComponent(nom)}`;

// Même normalisation que la base (normaliser_nom) pour la recherche.
export const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
