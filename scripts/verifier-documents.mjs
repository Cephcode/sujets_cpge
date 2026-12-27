// Vérifie la table documents (étape 6) : publication, lecture, modification,
// modération, fusion de chapitres, règles de stockage. Comptes de test temporaires
// (élèves A et B au profil complet, C sans profil, modérateur M), INE fictifs.
// Tout est supprimé à la fin.
// Lancement : node --env-file=.env scripts/verifier-documents.mjs
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const visiteur = createClient(url, pub, opts);

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const refuse = (r) => Boolean(r.error) || (Array.isArray(r.data) && r.data.length === 0);
const detail = (r) => r.error?.code ?? (Array.isArray(r.data) ? `${r.data.length} ligne(s)` : "");

const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const ineFictif = () => "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
const comptes = {}, fichiers = [], chapitres = [];

async function compte(nom, { profil = true, role } = {}) {
  const email = `test-documents-${nom}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`compte ${nom} : ${error.message}`);
  comptes[nom] = data.user.id;
  const c = createClient(url, pub, opts);
  await c.auth.signInWithPassword({ email, password });
  if (profil) {
    const r = await c.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Test", p_prenom: nom, p_ine: ineFictif(), p_charte: true });
    if (r.error) throw new Error(`profil ${nom} : ${r.error.message}`);
  }
  if (role) await admin.from("roles").insert({ user_id: data.user.id, role, attribue_par: null });
  return c;
}
async function envoyerFichier(client) {
  const nom = `${randomUUID()}.pdf`;
  const r = await client.storage.from("documents").upload(nom, pdf, { contentType: "application/pdf", cacheControl: "3600" });
  if (!r.error) fichiers.push(nom);
  return { nom, error: r.error };
}
const sujet = (fichier, extra = {}) => ({
  genre: "sujet", titre: "  DS n°1 :   test  ", cpge_id: "epo", filiere_id: "mpsi", matiere_id: "maths",
  type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: fichier, fichier_taille: pdf.length, fichier_pages: 1, ...extra,
});
const colonnesPubliques = "id, genre, titre, cpge_id, filiere_id, matiere_id, type_epreuve, chapitre_id, annee_scolaire, fichier_chemin, fichier_taille, statut, cree_le";

try {
  const A = await compte("a"), B = await compte("b"), C = await compte("c", { profil: false });
  const M = await compte("m", { profil: false, role: "moderateur" });

  // --- Stockage : envoi réservé aux profils complets
  let f = await envoyerFichier(C);
  verifier(Boolean(f.error), "un compte sans profil ne peut pas envoyer de fichier", f.error?.message);
  const fA = await envoyerFichier(A), fB = await envoyerFichier(B);
  verifier(!fA.error && !fB.error, "des élèves au profil complet envoient leurs fichiers");

  // --- Publication
  let r = await A.from("documents").insert(sujet(fA.nom)).select().single();
  const docA = r.data?.id;
  verifier(!r.error && r.data.statut === "publie" && r.data.auteur_id === comptes.a && r.data.titre === "DS n°1 : test",
    "un élève publie un sujet (statut « publié », à son nom, titre nettoyé)", r.error?.message);
  const fA2 = await envoyerFichier(A);
  r = await A.from("documents").insert(sujet(fA2.nom, { statut: "valide" })).select();
  verifier(refuse(r), "un élève ne peut pas publier un document déjà « validé »", detail(r));
  r = await A.from("documents").insert(sujet(fB.nom)).select();
  verifier(refuse(r), "un élève ne peut pas publier avec le fichier d'un autre", detail(r));
  r = await A.from("documents").insert(sujet(`${randomUUID()}.pdf`)).select();
  verifier(refuse(r), "un élève ne peut pas publier un fichier inexistant", detail(r));
  r = await A.from("documents").insert(sujet(fA2.nom, { auteur_id: comptes.b })).select();
  verifier(refuse(r), "un élève ne peut pas publier au nom d'un autre", detail(r));
  r = await A.from("documents").insert(sujet(fA2.nom, { genre: "exercice" })).select();
  verifier(refuse(r), "un exercice sans chapitre est refusé", detail(r));
  r = await A.from("documents").insert(sujet(fA2.nom, { cpge_id: "menapln", filiere_id: "pc" })).select();
  verifier(refuse(r), "combinaison CPGE / filière inexistante refusée", detail(r));
  r = await A.from("documents").insert(sujet(fA2.nom, { annee_scolaire: "2025-2027" })).select();
  verifier(refuse(r), "année scolaire incohérente (2025-2027) refusée", detail(r));
  r = await C.from("documents").insert(sujet(fA2.nom)).select();
  verifier(refuse(r), "un compte sans profil ne peut pas publier", detail(r));
  r = await visiteur.from("documents").insert(sujet(fA2.nom)).select();
  verifier(refuse(r), "un visiteur ne peut pas publier", detail(r));

  // --- Lecture
  r = await visiteur.from("documents").select(colonnesPubliques).eq("id", docA);
  verifier(r.data?.length === 1, "un visiteur voit le document en ligne", detail(r));
  r = await visiteur.from("documents").select("auteur_id").eq("id", docA);
  verifier(Boolean(r.error), "un visiteur ne peut pas savoir qui l'a publié (colonne auteur_id interdite)", r.error?.code);
  r = await visiteur.from("documents").select("revu_par, motif_retrait").eq("id", docA);
  verifier(Boolean(r.error), "un visiteur ne voit pas les colonnes de modération", r.error?.code);

  // --- Modifications
  r = await B.from("documents").update({ titre: "Piraté" }).eq("id", docA).select();
  verifier(refuse(r), "un autre élève ne peut pas modifier le document", detail(r));
  r = await B.from("documents").delete().eq("id", docA).select();
  verifier(refuse(r), "un autre élève ne peut pas supprimer le document", detail(r));
  r = await A.from("documents").update({ titre: "DS n°1 : analyse" }).eq("id", docA).select().single();
  verifier(!r.error && r.data.titre === "DS n°1 : analyse", "l'auteur modifie le titre", r.error?.message);
  r = await A.from("documents").update({ statut: "valide" }).eq("id", docA).select();
  verifier(Boolean(r.error), "l'auteur ne peut pas valider son propre document", r.error?.message);
  r = await A.from("documents").update({ fichier_chemin: fA2.nom }).eq("id", docA).select();
  verifier(Boolean(r.error), "l'auteur ne peut pas remplacer le fichier", r.error?.message);

  // --- Modération
  r = await M.from("documents").update({ statut: "valide" }).eq("id", docA).select().single();
  verifier(!r.error && r.data.statut === "valide" && r.data.revu_par === comptes.m && r.data.revu_le,
    "un modérateur valide (son nom et la date sont enregistrés)", r.error?.message);
  r = await A.from("documents").update({ titre: "DS n°1 : analyse et algèbre" }).eq("id", docA).select().single();
  verifier(r.data?.statut === "publie" && r.data?.revu_par === null, "un document validé puis modifié par l'auteur repasse en revue", r.data?.statut);
  r = await M.from("documents").update({ statut: "retire", motif_retrait: "Doublon" }).eq("id", docA).select().single();
  verifier(r.data?.statut === "retire", "un modérateur retire le document avec un motif", r.error?.message);
  r = await visiteur.from("documents").select("id").eq("id", docA);
  verifier(refuse(r), "un document retiré n'est plus visible des visiteurs", detail(r));
  r = await B.from("documents").select("id").eq("id", docA);
  verifier(refuse(r), "ni des autres élèves", detail(r));
  r = await A.from("documents").select("statut, motif_retrait").eq("id", docA).single();
  verifier(r.data?.statut === "retire" && r.data?.motif_retrait === "Doublon", "l'auteur voit son document retiré et le motif");
  r = await A.from("documents").update({ titre: "Je republie" }).eq("id", docA).select();
  verifier(refuse(r), "l'auteur ne peut plus modifier un document retiré", detail(r));

  // --- Stockage : suppression
  r = await B.storage.from("documents").remove([fA.nom]);
  let reste = (await admin.storage.from("documents").list("", { search: fA.nom })).data?.length === 1;
  verifier(reste, "un autre élève ne peut pas supprimer le fichier");
  r = await M.storage.from("documents").remove([fA.nom]);
  reste = (await admin.storage.from("documents").list("", { search: fA.nom })).data?.length === 1;
  verifier(!r.error && !reste, "un modérateur peut supprimer le fichier d'un document retiré", r.error?.message);

  // --- Fusion de chapitres
  const c1 = await A.from("chapitres").insert({ matiere_id: "maths", nom: "Séries entières (test)" }).select().single();
  const c2 = await B.from("chapitres").insert({ matiere_id: "maths", nom: "Série entière (test)" }).select().single();
  if (c1.data) chapitres.push(c1.data.id);
  if (c2.data) chapitres.push(c2.data.id);
  const fA3 = await envoyerFichier(A);
  r = await A.from("documents").insert({ ...sujet(fA3.nom), genre: "exercice", type_epreuve: null, chapitre_id: c2.data.id, titre: "Rayon de convergence" }).select().single();
  verifier(!r.error, "un élève publie un exercice dans un chapitre", r.error?.message);
  const exo = r.data?.id;
  r = await A.rpc("fusionner_chapitres", { p_source: c2.data.id, p_cible: c1.data.id });
  verifier(Boolean(r.error), "un élève ne peut pas fusionner des chapitres", r.error?.code);
  r = await M.rpc("fusionner_chapitres", { p_source: c2.data.id, p_cible: c1.data.id });
  const apres = await admin.from("documents").select("chapitre_id").eq("id", exo).single();
  const doublon = await admin.from("chapitres").select("id").eq("id", c2.data.id);
  const cible = await admin.from("chapitres").select("verifie").eq("id", c1.data.id).single();
  verifier(!r.error && r.data === 1 && apres.data.chapitre_id === c1.data.id && doublon.data.length === 0 && cible.data.verifie,
    "un modérateur fusionne : exercice déplacé, doublon supprimé, chapitre vérifié", r.error?.message ?? `${r.data} déplacé(s)`);

  // --- Suppression par l'auteur
  r = await A.from("documents").delete().eq("id", exo).select();
  verifier(r.data?.length === 1, "l'auteur supprime son document", detail(r));
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  // Ordre : comptes (supprime documents et profils par cascade), puis fichiers et chapitres.
  for (const id of Object.values(comptes)) await admin.auth.admin.deleteUser(id);
  if (fichiers.length) await admin.storage.from("documents").remove(fichiers);
  if (chapitres.length) await admin.from("chapitres").delete().in("id", chapitres);
  const t = await Promise.all([
    admin.from("documents").select("*", { count: "exact", head: true }),
    admin.from("chapitres").select("*", { count: "exact", head: true }),
    admin.storage.from("documents").list(""),
    admin.from("profils").select("*", { count: "exact", head: true }),
  ]);
  console.log(`\nNettoyage : ${Object.keys(comptes).length} compte(s) supprimé(s) ; restent documents ${t[0].count}, chapitres ${t[1].count}, fichiers ${t[2].data?.length}, profils ${t[3].count}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests des documents sont passés");
process.exit(echecs ? 1 : 0);
