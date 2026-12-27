// Vérifie le bucket "documents" et ses règles, puis nettoie tout ce qu'il a créé.
// Crée deux comptes de test temporaires (@example.com) au profil complet (INE fictifs,
// l'envoi de fichiers est réservé aux profils complets depuis l'étape 6) et un petit
// PDF, puis les supprime.
// Lancement : node --env-file=.env scripts/verifier-stockage.mjs
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const sec = process.env.SUPABASE_SECRET_KEY;
const BUCKET = "documents";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const admin = createClient(url, sec, opts);
const visiteur = createClient(url, pub, opts);

let echecs = 0;
const verifier = (attendu, libelle, detail = "") => {
  if (!attendu) echecs++;
  console.log(`${attendu ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};

// Plus petit PDF valide possible, quelques centaines d'octets.
const pdf = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n%%EOF\n",
);

const comptes = [];
async function creerEleve(lettre) {
  const email = `test-stockage-${lettre}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`création du compte ${lettre} : ${error.message}`);
  comptes.push(data.user.id);
  const client = createClient(url, pub, opts);
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw new Error(`connexion du compte ${lettre} : ${s.error.message}`);
  const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
  const p = await client.rpc("enregistrer_profil", {
    p_cpge: "epo", p_filiere: "mpsi", p_nom: "Test", p_prenom: lettre, p_ine: ine, p_charte: true,
  });
  if (p.error) throw new Error(`profil du compte ${lettre} : ${p.error.message}`);
  return client;
}

const nom = `${randomUUID()}.pdf`;
try {
  // 1. Un visiteur non connecté ne peut rien envoyer.
  {
    const { error } = await visiteur.storage.from(BUCKET).upload(`${randomUUID()}.pdf`, pdf, { contentType: "application/pdf" });
    verifier(Boolean(error), "un visiteur non connecté ne peut pas envoyer", error?.message);
  }

  const eleveA = await creerEleve("a");
  const eleveB = await creerEleve("b");

  // 2. Un élève connecté envoie un PDF au nom aléatoire.
  {
    const { error } = await eleveA.storage.from(BUCKET).upload(nom, pdf, { contentType: "application/pdf", cacheControl: "3600" });
    verifier(!error, "un élève connecté envoie un PDF", error?.message);
  }

  // 3. Lecture par le lien public, sans être connecté.
  const lien = visiteur.storage.from(BUCKET).getPublicUrl(nom).data.publicUrl;
  {
    const r = await fetch(lien);
    const corps = Buffer.from(await r.arrayBuffer());
    verifier(r.ok && corps.equals(pdf), "lecture par le lien public, sans compte", `HTTP ${r.status}, ${r.headers.get("content-type")}, cache-control: ${r.headers.get("cache-control")}`);
  }

  // 4. Refus d'un fichier qui n'est pas un PDF.
  {
    const { error } = await eleveA.storage.from(BUCKET).upload(`${randomUUID()}.pdf`, Buffer.from("pas un pdf"), { contentType: "image/png" });
    verifier(Boolean(error), "un fichier qui n'est pas un PDF est refusé", error?.message);
  }

  // 5. Refus d'un nom non aléatoire (nom d'élève, sous-dossier).
  for (const mauvais of ["Ouedraogo_INE123.pdf", `dossier/${randomUUID()}.pdf`]) {
    const { error } = await eleveA.storage.from(BUCKET).upload(mauvais, pdf, { contentType: "application/pdf" });
    verifier(Boolean(error), `le nom « ${mauvais.replace(/[0-9a-f-]{36}/, "<uuid>")} » est refusé`, error?.message);
  }

  // 6. Le fichier ne peut pas être remplacé, même par son auteur.
  {
    const { error } = await eleveA.storage.from(BUCKET).upload(nom, pdf, { contentType: "application/pdf", upsert: true });
    verifier(Boolean(error), "un fichier envoyé ne peut pas être remplacé", error?.message);
  }

  // 7. Ni un autre élève ni un visiteur ne peuvent le supprimer.
  for (const [qui, client] of [["un autre élève", eleveB], ["un visiteur", visiteur]]) {
    await client.storage.from(BUCKET).remove([nom]);
    const { data } = await admin.storage.from(BUCKET).list("", { search: nom });
    verifier(data?.some((f) => f.name === nom), `${qui} ne peut pas supprimer le fichier`);
  }

  // 8. L'auteur le supprime.
  {
    const { data, error } = await eleveA.storage.from(BUCKET).remove([nom]);
    const reste = (await admin.storage.from(BUCKET).list("", { search: nom })).data?.some((f) => f.name === nom);
    verifier(!error && data?.length === 1 && !reste, "l'auteur supprime son fichier", error?.message);
    const r = await fetch(lien);
    console.log(`       lien public juste après suppression : HTTP ${r.status}${r.ok ? " (encore servi par un cache)" : ""}`);
  }
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  // Nettoyage : fichiers de test restants (la clé secrète passe outre les règles), puis comptes.
  const { data: restants } = await admin.storage.from(BUCKET).list("", { search: nom });
  if (restants?.length) await admin.storage.from(BUCKET).remove(restants.map((f) => f.name));
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  const { data: tous } = await admin.storage.from(BUCKET).list("");
  console.log(`\nNettoyage : ${comptes.length} compte(s) de test supprimé(s), fichiers restants dans le bucket : ${tous?.length ?? "?"}`);
}

console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests du stockage sont passés");
process.exit(echecs ? 1 : 0);
