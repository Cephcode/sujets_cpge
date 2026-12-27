// Quarantaine des fichiers d'un document masqué (bucket privé « quarantaine »).
// Côté serveur uniquement, avec la clé secrète : un élève n'a aucun droit sur les
// fichiers des autres. Les noms de fichiers ne changent pas : un document restauré
// retrouve exactement le même lien public.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Fichiers = { fichier_chemin: string; corrige_chemin: string | null; apercu_chemin: string | null };

function liste(doc: Fichiers): { bucket: "documents" | "apercus"; chemin: string }[] {
  return [
    { bucket: "documents" as const, chemin: doc.fichier_chemin },
    ...(doc.corrige_chemin ? [{ bucket: "documents" as const, chemin: doc.corrige_chemin }] : []),
    ...(doc.apercu_chemin ? [{ bucket: "apercus" as const, chemin: doc.apercu_chemin }] : []),
  ];
}

// Déplace les fichiers vers la quarantaine. Sans effet sur un fichier déjà déplacé
// (on peut donc rappeler la fonction sans risque). Renvoie le nombre déplacés.
export async function mettreEnQuarantaine(doc: Fichiers): Promise<number> {
  const admin = createAdminClient();
  let deplaces = 0;
  for (const f of liste(doc)) {
    const { error } = await admin.storage.from(f.bucket).move(f.chemin, f.chemin, { destinationBucket: "quarantaine" });
    if (!error) deplaces++;
  }
  return deplaces;
}

// Remet les fichiers à leur place publique (document restauré par un modérateur).
export async function sortirDeQuarantaine(doc: Fichiers): Promise<number> {
  const admin = createAdminClient();
  let deplaces = 0;
  for (const f of liste(doc)) {
    const { error } = await admin.storage.from("quarantaine").move(f.chemin, f.chemin, { destinationBucket: f.bucket });
    if (!error) deplaces++;
  }
  return deplaces;
}

// Supprime les fichiers d'un document, où qu'ils soient (public ou quarantaine).
export async function supprimerFichiers(doc: Fichiers): Promise<void> {
  const admin = createAdminClient();
  const tous = liste(doc);
  await admin.storage.from("documents").remove(tous.filter((f) => f.bucket === "documents").map((f) => f.chemin));
  const apercus = tous.filter((f) => f.bucket === "apercus").map((f) => f.chemin);
  if (apercus.length) await admin.storage.from("apercus").remove(apercus);
  await admin.storage.from("quarantaine").remove(tous.map((f) => f.chemin));
}
