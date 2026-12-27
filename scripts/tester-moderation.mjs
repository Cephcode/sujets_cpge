// Test de bout en bout de la modération (étape 12) dans Chrome : arrivée du
// modérateur, valider, retirer, restaurer un document masqué (fichiers remis en
// place, même lien), retirer un document masqué, fusionner et renommer des
// chapitres, accès refusé aux visiteurs. Comptes de test temporaires.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/tester-moderation.mjs [http://localhost:3131]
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
const comptes = [], fichiers = [], chapitres = [];
let chrome = null;

async function compte(nom, { profil = true, role } = {}) {
  const email = `test-modo-${nom}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(12).toString("base64url");
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(data.user.id);
  const c = createClient(url, pub, opts);
  await c.auth.signInWithPassword({ email, password });
  if (profil) {
    const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
    await c.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Élève", p_prenom: nom, p_ine: ine, p_charte: true });
  }
  if (role) await admin.from("roles").insert({ user_id: data.user.id, role, attribue_par: null });
  return { c, email, password, id: data.user.id };
}
async function publier(c, titre, extra = {}) {
  const f = `${randomUUID()}.pdf`;
  await c.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" });
  fichiers.push(f);
  const { data, error } = await c.from("documents").insert({ genre: "sujet", titre, cpge_id: "epo", filiere_id: "mpsi",
    matiere_id: "maths", type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: f, fichier_taille: 2048, ...extra })
    .select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id, f };
}
const etat = async (id) => (await admin.from("documents").select("statut, revu_par").eq("id", id).maybeSingle()).data;
const dans = async (bucket, nom) => ((await admin.storage.from(bucket).list("", { search: nom })).data ?? []).some((o) => o.name === nom);

try {
  const A = await compte("auteur"), B = await compte("b"), C = await compte("c");
  const M = await compte("modo", { profil: false, role: "moderateur" });
  const T = { valider: `À valider ${TAG}`, retirer: `À retirer ${TAG}`, restaurer: `À restaurer ${TAG}`, retirerMasque: `Masqué à retirer ${TAG}` };
  const d1 = await publier(A.c, T.valider);
  const d2 = await publier(A.c, T.retirer);
  await B.c.from("signalements").insert({ document_id: d2.id, motif: "doublon" });
  const d3 = await publier(A.c, T.restaurer), d4 = await publier(A.c, T.retirerMasque);
  for (const d of [d3, d4]) { // 2 signalements → masqué ; fichiers en quarantaine (comme le serveur)
    await B.c.from("signalements").insert({ document_id: d.id, motif: "illisible", commentaire: "Pages floues" });
    await C.c.from("signalements").insert({ document_id: d.id, motif: "donnees_personnelles" });
    await admin.storage.from("documents").move(d.f, d.f, { destinationBucket: "quarantaine" });
  }
  verifier((await etat(d3.id)).statut === "masque" && await dans("quarantaine", d3.f), "préparation : 2 documents masqués, fichiers en quarantaine");
  const chB = (await A.c.from("chapitres").insert({ matiere_id: "maths", nom: `Séries entières ${TAG}` }).select("id").single()).data.id;
  const chA = (await B.c.from("chapitres").insert({ matiere_id: "maths", nom: `Serie entiere bis ${TAG}` }).select("id").single()).data.id;
  const chC = (await C.c.from("chapitres").insert({ matiere_id: "maths", nom: `intégrale generalisée ${TAG}` }).select("id").single()).data.id;
  chapitres.push(chA, chB, chC);
  const exo = await publier(B.c, `Exercice ${TAG}`, { genre: "exercice", type_epreuve: null, chapitre_id: chA });

  // --- Accès refusé à un visiteur
  const vis = await (await fetch(`${site}/moderation`)).text();
  verifier(vis.includes("Page introuvable") && !vis.includes(T.valider), "un visiteur ne peut pas ouvrir la modération");

  // --- Le modérateur se connecte
  chrome = await lancerChrome(site);
  const { aller, attendreQue, remplir, cliquerTexte, texte, js } = chrome;
  await aller("/connexion");
  await attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
  await remplir('input[name="email"]', M.email);
  await remplir('input[name="mot_de_passe"]', M.password);
  await cliquerTexte("button", "Se connecter");
  await attendreQue(`location.pathname === "/moderation"`, 20000, "arrivée sur la modération");
  await attendreQue(`document.body.innerText.includes(${JSON.stringify(T.valider)})`, 15000, "revue");
  let t = await texte();
  verifier(t.includes("Revue de la semaine") && t.includes(T.valider) && t.includes(T.retirer) && !t.includes(T.restaurer),
    "à la connexion, le modérateur arrive sur la revue (documents à vérifier, pas les masqués)");
  verifier(/Modération\s*\d+/.test(t) && t.includes("1 signalement"), "compteur d'attente dans l'en-tête, signalement visible sur la ligne");
  verifier(t.includes("Publié par auteur Élève"), "le modérateur voit qui a publié");

  const cliquerDansLigne = (titre, bouton, balise = "li") => js(`(() => {
    const ligne = [...document.querySelectorAll(${JSON.stringify(balise)})].find((l) => l.innerText.trim().split("\\n")[0].startsWith(${JSON.stringify(titre)}));
    const b = [...ligne.querySelectorAll("button")].find((x) => x.innerText.trim().startsWith(${JSON.stringify(bouton)}));
    b.click(); return true; })()`);

  await cliquerDansLigne(T.valider, "Valider");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(T.valider)})`, 20000, "validation");
  const e1 = await etat(d1.id);
  verifier(e1.statut === "valide" && e1.revu_par === M.id, "Valider : document vérifié, modérateur enregistré");

  await cliquerDansLigne(T.retirer, "Retirer");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(T.retirer)})`, 20000, "retrait");
  verifier(!(await etat(d2.id)) && !(await dans("documents", d2.f)), "Retirer : fiche et fichier supprimés définitivement");

  // --- Signalements
  await aller("/moderation/signalements");
  await attendreQue(`document.body.innerText.includes(${JSON.stringify(T.restaurer)})`, 15000, "signalements");
  t = await texte();
  verifier(t.includes("Il est illisible") && t.includes("« Pages floues »") && t.includes("par b Élève"), "motifs, commentaires et auteurs des signalements affichés");
  const lien = await js(`[...document.querySelectorAll("article")].find((a) => a.innerText.includes(${JSON.stringify(T.restaurer)})).querySelector('a[href*="/sign/"]')?.href`);
  const signe = lien ? await fetch(lien) : null;
  verifier(signe?.ok && new TextDecoder().decode((await signe.arrayBuffer()).slice(0, 5)) === "%PDF-", "lien temporaire vers le fichier en quarantaine");

  await cliquerDansLigne(T.restaurer, "Restaurer", "article");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(T.restaurer)})`, 20000, "restauration");
  const e3 = await etat(d3.id);
  const lienPublic = await fetch(`${url}/storage/v1/object/public/documents/${d3.f}?v=${Date.now()}`);
  const { count: nonTraites } = await admin.from("signalements").select("*", { count: "exact", head: true }).eq("document_id", d3.id).eq("traite", false);
  verifier(e3.statut === "valide" && await dans("documents", d3.f) && !(await dans("quarantaine", d3.f)) && lienPublic.ok && nonTraites === 0,
    "Restaurer : fichier remis en place, même lien public à nouveau valide, signalements traités");

  await cliquerDansLigne(T.retirerMasque, "Retirer", "article");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(T.retirerMasque)})`, 20000, "retrait du masqué");
  verifier(!(await etat(d4.id)) && !(await dans("quarantaine", d4.f)), "Retirer un document masqué : fiche et fichier en quarantaine supprimés");

  // --- Chapitres
  await aller("/moderation/chapitres");
  await attendreQue(`document.body.innerText.includes(${JSON.stringify(`Serie entiere bis ${TAG}`)})`, 15000, "chapitres");
  // Attendre que React ait pris la main sur la page (hydratation) avant d'agir sur
  // une liste déroulante contrôlée : sinon le choix est perdu.
  await attendreQue(`document.readyState === "complete"`, 15000, "page prête");
  await new Promise((r) => setTimeout(r, 1500));
  await js(`(() => { const li = [...document.querySelectorAll("li")].find((l) => l.innerText.trim().split("\\n")[0].startsWith(${JSON.stringify(`Serie entiere bis ${TAG}`)}));
    const s = li.querySelector('select[aria-label="Fusionner avec"]');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, ${JSON.stringify(chB)});
    s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await cliquerDansLigne(`Serie entiere bis ${TAG}`, "Fusionner");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(`Serie entiere bis ${TAG}`)})`, 20000, "fusion");
  const { data: ex } = await admin.from("documents").select("chapitre_id").eq("id", exo.id).single();
  const { data: restants } = await admin.from("chapitres").select("id, verifie").in("id", [chA, chB]);
  verifier(ex.chapitre_id === chB && restants.length === 1 && restants[0].verifie, "Fusionner : exercice déplacé, doublon supprimé, chapitre vérifié");

  await js(`(() => { const li = [...document.querySelectorAll("li")].find((l) => l.innerText.trim().split("\\n")[0].startsWith(${JSON.stringify(`intégrale generalisée ${TAG}`)}));
    const i = li.querySelector('input[aria-label="Nouveau nom"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(`Intégrales généralisées ${TAG}`)});
    i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
  await cliquerDansLigne(`intégrale generalisée ${TAG}`, "Renommer");
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(`intégrale generalisée ${TAG}`)})`, 20000, "renommage");
  const { data: c3 } = await admin.from("chapitres").select("nom, verifie").eq("id", chC).single();
  verifier(c3.nom === `Intégrales généralisées ${TAG}` && c3.verifie, "Renommer : nouveau nom, chapitre vérifié");
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
  try {
    console.log("       page :", await chrome?.js("location.href"));
    console.log("       lignes :", await chrome?.js(`[...document.querySelectorAll("li")].map((l) => l.innerText.replace(/\\s+/g, " ") + " [boutons : " + [...l.querySelectorAll("button")].map((b) => b.innerText + (b.disabled ? " (désactivé)" : "")).join(", ") + "] [choix : " + (l.querySelector("select")?.value ?? "") + "]").join(" || ")`));
    for (const l of chrome?.consoleChrome.slice(-8) ?? []) console.log("       console →", l);
    const { data: ch } = await admin.from("chapitres").select("nom, verifie, matiere_id").ilike("nom", `%${TAG}%`);
    console.log("       chapitres en base :", JSON.stringify(ch));
  } catch {}
} finally {
  await chrome?.fermer();
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  await admin.storage.from("documents").remove(fichiers);
  await admin.storage.from("quarantaine").remove(fichiers);
  await admin.from("chapitres").delete().in("id", chapitres);
  const t = await Promise.all([admin.from("documents").select("*", { count: "exact", head: true }),
    admin.from("chapitres").select("*", { count: "exact", head: true }), admin.from("roles").select("*", { count: "exact", head: true }),
    admin.storage.from("documents").list(""), admin.storage.from("quarantaine").list("")]);
  console.log(`\nNettoyage : ${comptes.length} compte(s) supprimé(s) ; restent documents ${t[0].count}, chapitres ${t[1].count}, rôles ${t[2].count} (les 2 administrateurs), fichiers ${t[3].data?.length} / quarantaine ${t[4].data?.length}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests de la modération sont passés");
process.exit(echecs ? 1 : 0);
