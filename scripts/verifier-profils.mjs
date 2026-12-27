// Vérifie les profils, l'INE, les rôles et la création de chapitres (étape 2).
// Crée des comptes de test temporaires (élèves A, B, C sans profil, modérateur M,
// administrateur D), puis les supprime. N'affiche aucun INE réel (INE fictifs).
// Lancement : node --env-file=.env scripts/verifier-profils.mjs
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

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

const comptes = {};
const chapitres = [];
async function compte(nom) {
  const email = `test-profils-${nom}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`compte ${nom} : ${error.message}`);
  const client = createClient(url, pub, opts);
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw new Error(`connexion ${nom} : ${s.error.message}`);
  comptes[nom] = data.user.id;
  return client;
}
// INE fictifs, aléatoires, au bon format.
const ineFictif = () => "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
const profil = (client, ine, extra = {}) =>
  client.rpc("enregistrer_profil", {
    p_cpge: "epo", p_filiere: "mpsi", p_nom: " Test  Élève ", p_prenom: "Prénom", p_ine: ine, p_charte: true, ...extra,
  });

try {
  const A = await compte("a"), B = await compte("b"), C = await compte("c");
  const M = await compte("m"), D = await compte("d");
  // Rôles posés avec la clé secrète (l'attribution par un admin est testée plus bas).
  await admin.from("roles").insert([
    { user_id: comptes.m, role: "moderateur", attribue_par: null },
    { user_id: comptes.d, role: "administrateur", attribue_par: null },
  ]);

  // --- Enregistrement du profil et format de l'INE
  const ineA = ineFictif(), ineB = ineFictif();
  const saisieA = `${ineA[0].toLowerCase()} ${ineA.slice(1, 4)} ${ineA.slice(4, 8)} ${ineA.slice(8)}`;
  let r = await profil(A, saisieA);
  verifier(!r.error, "un élève enregistre son profil (INE tapé avec espaces et « n » minuscule)", r.error?.message);
  r = await A.from("profils_prives").select("ine").single();
  verifier(r.data?.ine === ineA, "INE enregistré nettoyé : N + 11 chiffres, sans espace");
  r = await A.from("profils").select("nom").single();
  verifier(r.data?.nom === "Test Élève", "nom nettoyé (espaces en trop retirés)", r.data?.nom);

  r = await profil(B, ineA.replace("N", "n"));
  verifier(r.error?.code === "23505", "le même INE est refusé pour un autre compte", r.error?.code);
  r = await admin.from("profils").select("id").eq("id", comptes.b);
  verifier(r.data?.length === 0, "après ce refus, aucun profil à moitié créé pour B");

  for (const mauvais of ["N1234", "12345678901", "X12345678901", "N123456789012", "N1234567890A"]) {
    r = await profil(B, mauvais);
    verifier(Boolean(r.error), `INE « ${mauvais} » refusé`, r.error?.code);
  }
  r = await profil(B, ineB, { p_cpge: "menapln", p_filiere: "pc" });
  verifier(r.error?.code === "23503", "combinaison CPGE / filière inexistante refusée (MENAPLN + PC)", r.error?.code);
  r = await profil(B, ineB, { p_charte: false });
  verifier(Boolean(r.error), "charte non acceptée : refusé", r.error?.code);
  r = await profil(B, ineB, { p_cpge: "2ie", p_filiere: "mp2i" });
  verifier(!r.error, "B enregistre un profil valide (2iE, MP2I)", r.error?.message);
  r = await visiteur.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "x", p_prenom: "y", p_ine: ineFictif(), p_charte: true });
  verifier(Boolean(r.error), "un visiteur ne peut pas créer de profil", r.error?.code);

  // --- Qui voit quoi
  r = await A.from("profils").select("id");
  verifier(r.data?.length === 1 && r.data[0].id === comptes.a, "un élève ne voit que son propre profil", detail(r));
  r = await A.from("profils_prives").select("id");
  verifier(r.data?.length === 1 && r.data[0].id === comptes.a, "un élève ne voit que son propre INE", detail(r));
  r = await visiteur.from("profils").select("id");
  verifier(refuse(r), "un visiteur ne voit aucun profil", detail(r));
  r = await visiteur.from("profils_prives").select("id");
  verifier(refuse(r), "un visiteur ne voit aucun INE", detail(r));
  r = await M.from("profils").select("id").in("id", [comptes.a, comptes.b]);
  verifier(r.data?.length === 2, "un modérateur voit les profils (nom, CPGE) pour la revue", detail(r));
  r = await M.from("profils_prives").select("id");
  verifier(refuse(r), "un modérateur NE voit PAS les INE", detail(r));
  r = await D.from("profils_prives").select("id").in("id", [comptes.a, comptes.b]);
  verifier(r.data?.length === 2, "un administrateur voit les INE", detail(r));

  // --- Modifications
  r = await A.from("profils").update({ filiere_id: "mp" }).eq("id", comptes.a).select();
  verifier(r.data?.length === 1, "un élève change sa filière (passage en 2e année)", detail(r));
  r = await A.from("profils").update({ nom: "Pirate" }).eq("id", comptes.b).select();
  verifier(refuse(r), "un élève ne peut pas modifier le profil d'un autre", detail(r));
  r = await A.from("profils_prives").update({ ine: ineFictif() }).eq("id", comptes.a).select();
  verifier(refuse(r), "un élève ne peut pas modifier son INE", detail(r));
  r = await D.from("profils_prives").update({ ine: ineFictif() }).eq("id", comptes.a).select();
  verifier(r.data?.length === 1, "un administrateur peut corriger un INE", detail(r));

  // --- Rôles
  r = await A.from("roles").insert({ user_id: comptes.a, role: "administrateur" }).select();
  verifier(refuse(r), "un élève ne peut pas se donner un rôle", detail(r));
  r = await M.from("roles").insert({ user_id: comptes.b, role: "moderateur" }).select();
  verifier(refuse(r), "un modérateur ne peut pas attribuer de rôle", detail(r));
  r = await D.from("roles").insert({ user_id: comptes.b, role: "moderateur" }).select();
  verifier(r.data?.length === 1 && r.data[0].attribue_par === comptes.d, "un administrateur nomme un modérateur (attribué par lui)", detail(r));
  r = await D.from("roles").delete().eq("user_id", comptes.b).select();
  verifier(r.data?.length === 1, "un administrateur retire un rôle", detail(r));
  // Les fonctions de droits sont dans le schéma privé : pas appelables par l'API.
  for (const f of ["est_moderateur", "est_administrateur", "profil_complet", "roles_garder_un_admin"]) {
    const v = await visiteur.rpc(f), e = await A.rpc(f);
    verifier(Boolean(v.error) && Boolean(e.error), `la fonction ${f} n'est pas appelable par l'API`, `${v.error?.code} / ${e.error?.code}`);
  }
  const { count: nbAdmins } = await admin.from("roles").select("*", { count: "exact", head: true }).eq("role", "administrateur");
  if (nbAdmins === 1) {
    r = await D.from("roles").delete().eq("user_id", comptes.d).select();
    verifier(Boolean(r.error), "le dernier administrateur ne peut pas retirer son rôle", r.error?.message);
  } else {
    console.log(`       (test « dernier administrateur » sauté : ${nbAdmins} administrateurs existent)`);
  }

  // --- Chapitres
  r = await A.from("chapitres").insert({ matiere_id: "maths", nom: "Chapitre de test A" }).select().single();
  if (r.data) chapitres.push(r.data.id);
  verifier(!r.error && r.data.verifie === false && r.data.cree_par === comptes.a, "un élève au profil complet crée un chapitre (à vérifier, à son nom)", r.error?.message);
  r = await C.from("chapitres").insert({ matiere_id: "maths", nom: "Chapitre de test C" }).select();
  verifier(refuse(r), "un compte sans profil ne peut pas créer de chapitre", detail(r));
  r = await A.from("chapitres").insert({ matiere_id: "maths", nom: "Chapitre vérifié pirate", verifie: true }).select();
  verifier(refuse(r), "un élève ne peut pas créer un chapitre déjà « vérifié »", detail(r));
  r = await A.from("chapitres").update({ nom: "Renommé" }).eq("id", chapitres[0]).select();
  verifier(refuse(r), "un élève ne peut pas renommer un chapitre", detail(r));
  r = await M.from("chapitres").update({ verifie: true }).eq("id", chapitres[0]).select();
  verifier(r.data?.length === 1, "un modérateur vérifie un chapitre", detail(r));
  r = await visiteur.from("chapitres").insert({ matiere_id: "maths", nom: "Chapitre visiteur" }).select();
  verifier(refuse(r), "un visiteur ne peut pas créer de chapitre", detail(r));
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  if (chapitres.length) await admin.from("chapitres").delete().in("id", chapitres);
  let supprimes = 0;
  for (const id of Object.values(comptes)) {
    const d = await admin.auth.admin.deleteUser(id);
    if (d.error) console.log(`       suppression d'un compte de test impossible : ${d.error.message}`);
    else supprimes++;
  }
  const t = await Promise.all(["profils", "profils_prives", "roles"].map((n) => admin.from(n).select("*", { count: "exact", head: true })));
  console.log(`\nNettoyage : ${supprimes} compte(s) supprimé(s) ; restent profils ${t[0].count}, INE ${t[1].count}, rôles ${t[2].count}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests des profils et rôles sont passés");
process.exit(echecs ? 1 : 0);
