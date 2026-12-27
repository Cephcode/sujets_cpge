// Années scolaires (« 2025-2026 »), partagé entre navigateur et serveur.
// L'année scolaire commence en septembre.
export const PREMIERE_ANNEE = 1990;

export function anneeDebutCourante(date = new Date()): number {
  return date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
}

// « 2024 » → « 2024-2025 » ; laisse le reste tel quel.
export function completerAnnee(saisie: string): string {
  const s = saisie.replace(/\s/g, "").replace(/[/–—]/g, "-");
  return /^\d{4}$/.test(s) ? `${s}-${Number(s) + 1}` : s;
}

// Message d'erreur en français, ou null si l'année est valide.
export function verifierAnnee(valeur: string, date = new Date()): string | null {
  const m = valeur.match(/^(\d{4})-(\d{4})$/);
  if (!m) return "Année scolaire attendue sous la forme 2024-2025.";
  const debut = Number(m[1]), fin = Number(m[2]);
  if (fin !== debut + 1) return "Les deux années doivent se suivre (par exemple 2024-2025).";
  if (debut < PREMIERE_ANNEE) return `L'année scolaire doit être ${PREMIERE_ANNEE}-${PREMIERE_ANNEE + 1} ou plus récente.`;
  if (debut > anneeDebutCourante(date)) return "Cette année scolaire n'a pas encore commencé.";
  return null;
}
