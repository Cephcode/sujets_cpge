// Test des signalements (étape 11) : droits en base, masquage au 2e signalement,
// quarantaine des fichiers, lien public coupé, document invisible, vue de l'auteur,
// suppression d'un document masqué, filet de sécurité de la tâche quotidienne.
// Comptes de test temporaires (INE fictifs), tout est supprimé à la fin.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/tester-signalements.mjs [http://localhost:3131]
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { lancerChrome } from "./outils-chrome.mjs";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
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
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const comptes = [], fichiers = [];
let chrome = null;

async function compte(nom, profil = true) {
  const email = `test-signal-${nom}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(12).toString("base64url");
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(data.user.id);
  const c = createClient(url, pub, opts);
  await c.auth.signInWithPassword({ email, password });
  if (profil) {
    const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
    await c.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Test", p_prenom: nom, p_ine: ine, p_charte: true });
  }
  return { c, email, password, id: data.user.id };
}
async function publier(c, titre) {
  const f = `${randomUUID()}.pdf`, a = `${randomUUID()}.webp`;
  await c.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" });
  const img = await sharp({ create: { width: 300, height: 424, channels: 3, background: "#fff" } }).webp().toBuffer();
  await c.storage.from("apercus").upload(a, img, { contentType: "image/webp" });
  fichiers.push(f, a);
  const { data, error } = await c.from("documents").insert({ genre: "sujet", titre, cpge_id: "epo", filiere_id: "mpsi",
    matiere_id: "maths", type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: f, fichier_taille: 2048, apercu_chemin: a })
    .select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id, f, a };
}
const dansBucket = async (bucket, nom) => ((await admin.storage.from(bucket).list("", { search: nom })).data ?? []).some((o) => o.name === nom);
const statut = async (id) => (await admin.from("documents").select("statut").eq("id", id).maybeSingle()).data?.statut;

try {
  const A = await compte("auteur"), B = await compte("b"), C = await compte("c"), D = await compte("sansprofil", false);
  const titre = `Sujet à signaler ${randomBytes(2).toString("hex")}`;
  const doc = await publier(A.c, titre);
  const lienPublic = `${url}/storage/v1/object/public/documents/${doc.f}`;
  const avant = await fetch(lienPublic); // met le fichier dans le cache, comme un vrai visiteur
  verifier(avant.ok, "avant tout signalement, le lien public du fichier fonctionne");

  // --- Droits en base
  let r = await A.c.from("signalements").insert({ document_id: doc.id, motif: "doublon" }).select();
  verifier(Boolean(r.error), "l'auteur ne peut pas signaler son propre document", r.error?.code);
  r = await D.c.from("signalements").insert({ document_id: doc.id, motif: "doublon" }).select();
  verifier(Boolean(r.error), "un compte sans profil ne peut pas signaler", r.error?.code);
  r = await visiteur.from("signalements").insert({ document_id: doc.id, motif: "doublon" }).select();
  verifier(Boolean(r.error), "un visiteur ne peut pas signaler", r.error?.code);
  r = await B.c.from("signalements").insert({ document_id: doc.id, motif: "illisible" }).select();
  verifier(!r.error, "un élève au profil complet signale le document", r.error?.message);
  r = await B.c.from("signalements").insert({ document_id: doc.id, motif: "doublon" }).select();
  verifier(r.error?.code === "23505", "le même élève ne peut pas signaler deux fois", r.error?.code);
  verifier(await statut(doc.id) === "publie", "après 1 signalement, le document reste en ligne");
  r = await A.c.from("signalements").select("id");
  verifier(r.data?.length === 0, "l'auteur du document ne voit pas qui l'a signalé", `${r.data?.length} ligne(s)`);

  // --- 2e signalement, dans le navigateur, par l'élève C
  chrome = await lancerChrome(site);
  const { aller, attendreQue, remplir, cliquerTexte, texte, js } = chrome;
  const connecter = async (e) => {
    await aller("/connexion");
    await attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
    await remplir('input[name="email"]', e.email);
    await remplir('input[name="mot_de_passe"]', e.password);
    await cliquerTexte("button", "Se connecter");
    await attendreQue(`location.pathname === "/"`, 20000, "accueil");
  };
  await connecter(C);
  await aller(`/documents/${doc.id}`);
  await attendreQue(`document.body.innerText.includes("Signaler ce document")`, 15000, "fiche");
  await cliquerTexte("a", "Signaler ce document");
  await attendreQue(`!!document.querySelector('input[name="motif"]')`, 15000, "formulaire de signalement");
  await js(`document.querySelector('input[name="motif"][value="donnees_personnelles"]').click()`);
  await cliquerTexte("button", "Envoyer le signalement");
  await attendreQue(`document.body.innerText.includes("votre signalement est enregistré")`, 20000, "confirmation");
  verifier(true, "signalement envoyé depuis la fiche, avec confirmation");

  verifier(await statut(doc.id) === "masque", "au 2e signalement, le document est masqué");
  const enQuarantaine = await dansBucket("quarantaine", doc.f) && await dansBucket("quarantaine", doc.a);
  const encorePublic = await dansBucket("documents", doc.f) || await dansBucket("apercus", doc.a);
  verifier(enQuarantaine && !encorePublic, "fichier et vignette déplacés dans la quarantaine (bucket privé)");
  const apres = await fetch(`${lienPublic}?nouveau=${Date.now()}`);
  const apresCache = await fetch(lienPublic);
  verifier(!apres.ok, "le lien public du fichier ne fonctionne plus (requête sans cache)", `HTTP ${apres.status}`);
  console.log(`       même lien, déjà en cache chez un visiteur : HTTP ${apresCache.status}${apresCache.ok ? " (encore servi par le cache, jusqu'à 1 h)" : ""}`);
  const page = await (await fetch(`${site}/parcourir?q=${encodeURIComponent(titre)}`)).text();
  // (le titre cherché s'affiche dans « Résultats pour… » : on vérifie l'absence du lien vers la fiche)
  verifier(!page.includes(`/documents/${doc.id}`) && /0 document/.test(page.replace(/<!-- -->/g, "")), "le document masqué n'apparaît plus dans Parcourir");
  const fiche = await (await fetch(`${site}/documents/${doc.id}`)).text();
  verifier(fiche.includes("Page introuvable"), "sa fiche affiche « Page introuvable »");

  // --- Vue de l'auteur, puis suppression du document masqué
  await cliquerTexte("a", "Retour aux sujets").catch(() => {});
  await aller("/mon-espace");
  await attendreQue(`document.body.innerText.includes("Se déconnecter")`, 15000, "Mon espace");
  await cliquerTexte("button", "Se déconnecter");
  await attendreQue(`location.pathname === "/" && document.body.innerText.includes("Se connecter")`, 15000, "déconnexion");
  await connecter(A);
  await aller("/mon-espace");
  await attendreQue(`document.body.innerText.includes("Mes documents")`, 15000, "Mon espace");
  verifier((await texte()).includes("En attente de revue"), "l'auteur voit « En attente de revue » dans Mon espace");
  await cliquerTexte("button", `Supprimer ${titre}`);
  await attendreQue(`!document.body.innerText.includes(${JSON.stringify(titre)})`, 20000, "suppression");
  verifier(!(await statut(doc.id)) && !(await dansBucket("quarantaine", doc.f)) && !(await dansBucket("quarantaine", doc.a)),
    "l'auteur supprime son document masqué : ligne et fichiers en quarantaine supprimés");

  // --- Filet de sécurité de la tâche quotidienne
  const doc2 = await publier(A.c, `Masqué sans quarantaine ${randomBytes(2).toString("hex")}`);
  await admin.from("documents").update({ statut: "masque" }).eq("id", doc2.id); // simule un échec du déplacement
  const secret = process.env.CRON_SECRET;
  const rep = await fetch(`${site}/api/maintien`, { headers: { authorization: `Bearer ${secret}` } });
  const corps = await rep.json();
  verifier(rep.ok && corps.fichiers_mis_en_quarantaine >= 2 && await dansBucket("quarantaine", doc2.f) && !(await dansBucket("documents", doc2.f)),
    "la tâche quotidienne met en quarantaine les fichiers d'un document masqué oubliés", `${corps.fichiers_mis_en_quarantaine} fichier(s)`);
  await admin.from("documents").delete().eq("id", doc2.id);
  await admin.storage.from("quarantaine").remove([doc2.f, doc2.a]);
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
  try { console.log("       page :", await chrome?.js("location.href")); for (const l of chrome?.consoleChrome.slice(-8) ?? []) console.log("       console →", l); } catch {}
} finally {
  await chrome?.fermer();
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  await admin.storage.from("documents").remove(fichiers);
  await admin.storage.from("apercus").remove(fichiers);
  await admin.storage.from("quarantaine").remove(fichiers);
  const t = await Promise.all([admin.from("documents").select("*", { count: "exact", head: true }),
    admin.from("signalements").select("*", { count: "exact", head: true }),
    admin.storage.from("documents").list(""), admin.storage.from("apercus").list(""), admin.storage.from("quarantaine").list("")]);
  console.log(`\nNettoyage : ${comptes.length} compte(s) supprimé(s) ; restent documents ${t[0].count}, signalements ${t[1].count}, fichiers ${t[2].data?.length} / ${t[3].data?.length} / ${t[4].data?.length}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests des signalements sont passés");
process.exit(echecs ? 1 : 0);
