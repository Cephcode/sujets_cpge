// Motifs de signalement (mêmes valeurs que l'énumération motif_signalement en base).
export const MOTIFS: Record<string, string> = {
  doublon: "C'est un doublon d'un document déjà en ligne",
  hors_charte: "Il ne respecte pas la charte d'utilisation",
  illisible: "Il est illisible ou incomplet",
  donnees_personnelles: "Il contient des informations personnelles (nom, notes…)",
  autre: "Autre raison",
};
