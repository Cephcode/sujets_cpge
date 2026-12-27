// Test de bout en bout de l'administration (étape 13) dans Chrome : recherche
// (nom, e-mail, INE), rôles, mot de passe temporaire, INE, suppression de compte,
// garde-fous, changement de mot de passe par l'élève, accès refusé aux modérateurs.
// Comptes de test temporaires (INE fictifs). N'affiche aucun e-mail réel.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/tester-administration.mjs [http://localhost:3131]
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { lancerChrome } from "./outils-chrome.mjs";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const TAG = randomBytes(2).toString("hex");
const ineFictif = () => "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
const comptes = [], fichiers = [];
let chrome = null;

async function compte(nom, { profil = true, role } = {}) {
  const email = `test-admin-${nom}-${TAG}@example.com`;
  const password = randomBytes(12).toString("base64url");
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(data.user.id);
  const c = createClient(url, pub, opts);
  await c.auth.signInWithPassword({ email, password });
  let ine = null;
  if (profil) { ine = ineFictif(); await c.rpc("enregistrer_profil", { p_cpge: "insup", p_filiere: "mp", p_nom: `Nom${nom}`, p_prenom: `Prenom${TAG}`, p_ine: ine, p_charte: true }); }
  if (role) await admin.from("roles").insert({ user_id: data.user.id, role, attribue_par: null });
  return { c, email, password, id: data.user.id, ine, nom };
}
const peutSeConnecter = async (email, password) => !(await createClient(url, pub, opts).auth.signInWithPassword({ email, password })).error;

try {
  const X = await compte("chef", { profil: false, role: "administrateur" });
  const Y = await compte("autreadmin", { profil: false, role: "administrateur" });
  const M = await compte("modo", { profil: false, role: "moderateur" });
  const S = await compte("eleve");
  const T = await compte("asupprimer");
  const f = `${randomUUID()}.pdf`;
  await T.c.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" }); fichiers.push(f);
  const { data: docT } = await T.c.from("documents").insert({ genre: "sujet", titre: `Doc de T ${TAG}`, cpge_id: "insup", filiere_id: "mp",
    matiere_id: "maths", type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: f, fichier_taille: 2048 }).select("id").single();

  chrome = await lancerChrome(site);
  const { aller, attendreQue, remplir, cliquerTexte, texte, js } = chrome;
  const connecter = async (e, mdp = e.password) => {
    await aller("/connexion");
    await attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
    await remplir('input[name="email"]', e.email);
    await remplir('input[name="mot_de_passe"]', mdp);
    await cliquerTexte("button", "Se connecter");
    await attendreQue(`location.pathname !== "/connexion"`, 20000, "après connexion");
  };
  const deconnecter = async () => {
    await aller("/mon-espace");
    await attendreQue(`document.body.innerText.includes("Se déconnecter")`, 15000, "Mon espace");
    await cliquerTexte("button", "Se déconnecter");
    await attendreQue(`location.pathname === "/" && document.body.innerText.includes("Se connecter")`, 15000, "déconnexion");
  };
  const pret = async () => { await attendreQue(`document.readyState === "complete"`, 15000, "page prête"); await new Promise((r) => setTimeout(r, 1200)); };
  const chercher = async (q) => {
    await aller(`/moderation/comptes?q=${encodeURIComponent(q)}`);
    await attendreQue(`document.body.innerText.includes("Résultats pour")`, 20000, "résultats");
    await pret();
  };
  const dansCarte = (debut, code) => js(`(() => { const a = [...document.querySelectorAll("article")].find((x) => x.innerText.trim().startsWith(${JSON.stringify(debut)}) || x.innerText.includes(${JSON.stringify(debut)})); ${code} })()`);
  const cliquerCarte = (debut, bouton) => dansCarte(debut, `[...a.querySelectorAll("button")].find((b) => b.innerText.trim().startsWith(${JSON.stringify(bouton)})).click(); return true;`);

  // --- Modérateur : pas d'accès
  await connecter(M);
  await aller("/moderation/comptes");
  await attendreQue(`document.body.innerText.includes("Page introuvable")`, 15000, "introuvable");
  await aller("/moderation");
  await attendreQue(`document.body.innerText.includes("Revue de la semaine")`, 15000, "revue");
  verifier(!(await texte()).includes("Comptes et rôles"), "un modérateur n'a ni le lien ni l'accès « Comptes et rôles »");
  await deconnecter();

  // --- Administrateur
  await connecter(X);
  await aller("/moderation/comptes");
  await attendreQue(`document.body.innerText.includes("Équipe de modération")`, 20000, "équipe");
  let t = await texte();
  verifier(t.includes("Comptes et rôles") && t.includes(X.email) && t.includes("(vous)") && t.includes(M.email), "sans recherche : l'équipe de modération (dont « vous »)");

  await chercher(`Nomeleve`);
  t = await texte();
  verifier(t.includes(S.email) && t.includes(`INE ••••••${S.ine.slice(-4)}`) && !(await js("document.documentElement.outerHTML")).includes(S.ine),
    "recherche par nom : compte trouvé, INE masqué (jamais complet dans la page)");
  await chercher(`test-admin-eleve-${TAG}`);
  verifier((await texte()).includes(S.email), "recherche par e-mail");
  await chercher(S.ine);
  verifier((await texte()).includes(S.email), "recherche par INE exact");

  // Rôle : modérateur puis élève
  await dansCarte(`Prenom${TAG} Nomeleve`, `const s = a.querySelector("select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "moderateur"); s.dispatchEvent(new Event("change", { bubbles: true })); return true;`);
  await cliquerCarte(`Prenom${TAG} Nomeleve`, "Appliquer");
  await attendreQue(`document.body.innerText.includes("Rôle mis à jour")`, 15000, "rôle");
  let { data: role } = await admin.from("roles").select("role, attribue_par").eq("user_id", S.id).maybeSingle();
  verifier(role?.role === "moderateur" && role.attribue_par === X.id, "nommer un élève modérateur (attribué par l'administrateur)");
  await chercher(S.ine);
  await dansCarte(`Prenom${TAG} Nomeleve`, `const s = a.querySelector("select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "eleve"); s.dispatchEvent(new Event("change", { bubbles: true })); return true;`);
  await cliquerCarte(`Prenom${TAG} Nomeleve`, "Appliquer");
  await attendreQue(`document.body.innerText.includes("Rôle mis à jour")`, 15000, "rôle");
  ({ data: role } = await admin.from("roles").select("role").eq("user_id", S.id).maybeSingle());
  verifier(!role, "lui retirer son rôle (redevient élève)");

  // Mot de passe temporaire
  await chercher(S.ine);
  await cliquerCarte(`Prenom${TAG} Nomeleve`, "Réinitialiser le mot de passe");
  await attendreQue(`document.body.innerText.includes("Mot de passe temporaire")`, 15000, "mot de passe");
  const temporaire = await js(`document.querySelector('[role="status"] strong')?.innerText`);
  verifier(/^[A-Za-z]{4}-\d{4}-[A-Za-z]{4}$/.test(temporaire ?? "") && await peutSeConnecter(S.email, temporaire) && !(await peutSeConnecter(S.email, S.password)),
    "mot de passe temporaire affiché une fois : l'élève se connecte avec, l'ancien ne marche plus");

  // INE
  await chercher(S.ine);
  await dansCarte(`Prenom${TAG} Nomeleve`, `const i = a.querySelector('input[aria-label="INE corrigé"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, "N12"); i.dispatchEvent(new Event("input", { bubbles: true })); return true;`);
  await cliquerCarte(`Prenom${TAG} Nomeleve`, "Corriger");
  await attendreQue(`document.body.innerText.includes("suivie de 11 chiffres")`, 15000, "erreur INE");
  const nouvelIne = ineFictif();
  await dansCarte(`Prenom${TAG} Nomeleve`, `const i = a.querySelector('input[aria-label="INE corrigé"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(`n ${nouvelIne.slice(1)}`)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true;`);
  await cliquerCarte(`Prenom${TAG} Nomeleve`, "Corriger");
  await attendreQue(`document.body.innerText.includes("INE corrigé.")`, 15000, "INE corrigé");
  const { data: prive } = await admin.from("profils_prives").select("ine").eq("id", S.id).single();
  verifier(prive.ine === nouvelIne, "INE mal formé refusé, puis INE corrigé (nettoyé)");

  // Garde-fous et suppression
  await chercher(`test-admin-autreadmin-${TAG}`);
  await cliquerCarte(Y.email, "Supprimer le compte");
  await attendreQue(`document.body.innerText.includes("Retirez d'abord son rôle")`, 15000, "garde-fou administrateur");
  verifier(true, "impossible de supprimer un administrateur sans lui retirer son rôle");
  await chercher(`test-admin-chef-${TAG}`);
  verifier(!(await dansCarte(X.email, `return [...a.querySelectorAll("button")].some((b) => b.innerText.includes("Supprimer le compte"));`)), "pas de bouton pour supprimer son propre compte");
  await chercher(`test-admin-asupprimer-${TAG}`);
  await cliquerCarte(`Prenom${TAG} Nomasupprimer`, "Supprimer le compte");
  await attendreQue(`document.body.innerText.includes("Compte supprimé") || document.body.innerText.includes("Aucun compte")`, 20000, "suppression");
  const { data: u } = await admin.auth.admin.getUserById(T.id);
  const { data: d } = await admin.from("documents").select("id").eq("id", docT.id);
  const resteFichier = ((await admin.storage.from("documents").list("", { search: f })).data ?? []).length;
  verifier(!u?.user && d.length === 0 && resteFichier === 0, "supprimer un compte : compte, documents et fichiers supprimés");
  await deconnecter();

  // --- L'élève choisit son nouveau mot de passe
  await connecter(S, temporaire);
  await aller("/mon-espace/profil");
  await attendreQue(`document.body.innerText.includes("Changer mon mot de passe")`, 15000, "profil");
  await pret();
  const nouveau = `Nouveau-${randomBytes(4).toString("hex")}`;
  await remplir('input[autocomplete="new-password"]', nouveau);
  await js(`(() => { const i = document.querySelectorAll('input[autocomplete="new-password"]')[1]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(nouveau)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
  await cliquerTexte("button", "Changer le mot de passe");
  await attendreQue(`document.body.innerText.includes("Mot de passe changé")`, 15000, "changement");
  verifier(await peutSeConnecter(S.email, nouveau) && !(await peutSeConnecter(S.email, temporaire)), "l'élève choisit lui-même un nouveau mot de passe (le temporaire ne marche plus)");
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
  try { console.log("       page :", await chrome?.js("location.href")); console.log("       texte :", (await chrome?.texte())?.replace(/\s+/g, " ").slice(0, 400)); } catch {}
} finally {
  await chrome?.fermer();
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  await admin.storage.from("documents").remove(fichiers);
  const [{ count: r }, { count: p }] = await Promise.all([admin.from("roles").select("*", { count: "exact", head: true }), admin.from("profils").select("*", { count: "exact", head: true })]);
  const { data: tous } = await admin.auth.admin.listUsers();
  console.log(`\nNettoyage : ${comptes.length} compte(s) de test supprimé(s) ; restent ${tous.users.length} compte(s), ${r} rôle(s), ${p} profil(s)`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests de l'administration sont passés");
process.exit(echecs ? 1 : 0);
