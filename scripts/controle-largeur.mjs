// Contrôle de la largeur sur téléphone : aucune page ne doit déborder sur le côté
// (défilement horizontal ou contenu coupé) à 320, 360 et 390 px de large.
// Crée un élève administrateur, un administrateur sans profil (adresse e-mail très
// longue) et deux documents de test (dont un titre sans espace), puis supprime tout.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/controle-largeur.mjs [http://localhost:3131]
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { lancerChrome } from "./outils-chrome.mjs";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const LARGEURS = [320, 360, 390, 412];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Dans la page : éléments qui dépassent le bord droit (hors zones prévues pour défiler).
const MESURE = `(() => {
  const vw = document.documentElement.clientWidth;
  const defile = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return p !== document.body && p !== document.documentElement; } return false; };
  const fautifs = [];
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || getComputedStyle(el).position === "fixed") continue;
    if ((r.right > vw + 1 || r.left < -1) && !defile(el)) fautifs.push(el);
  }
  // On garde les plus profonds : ce sont eux qui poussent la page.
  const feuilles = fautifs.filter((el) => !fautifs.some((x) => x !== el && el.contains(x)));
  // Zones qui défilent sur le côté ou coupent leur contenu (texte tronqué volontairement exclu).
  const internes = [];
  for (const el of document.body.querySelectorAll("*")) {
    const st = getComputedStyle(el);
    if (!["auto", "scroll", "hidden", "clip"].includes(st.overflowX) || el.scrollWidth <= el.clientWidth + 1) continue;
    if (el.clientWidth <= 1 || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) continue; // textes pour lecteurs d'écran, champs
    if (st.textOverflow === "ellipsis" || el.tagName === "FIGURE" || el.querySelector(":scope > img, :scope > svg")) continue;
    if ((el.closest("[role=tablist]") || el.dataset.defile === "oui") && st.overflowX === "auto") continue; // défilement voulu

    internes.push(el.tagName.toLowerCase() + "." + String(el.className?.baseVal ?? el.className).split(" ").slice(0, 4).join(".") + " (" + st.overflowX + ") « " + (el.textContent || "").trim().slice(0, 40) + " » : " + (el.scrollWidth - el.clientWidth) + " px cachés");
  }
  // En-tête : le logo et les boutons de compte doivent rester sur la même ligne.
  const logo = document.querySelector("header a[aria-label='Sujets CPGE, accueil']"), boutons = document.querySelector("header .ml-auto");
  if (logo && boutons && boutons.getBoundingClientRect().height && Math.abs(logo.getBoundingClientRect().top - boutons.getBoundingClientRect().top) > 12)
    internes.push("en-tête sur deux lignes : les boutons passent sous le logo");
  return {
    internes: internes.slice(0, 6),
    debord: document.documentElement.scrollWidth - vw,
    elements: feuilles.slice(0, 6).map((el) => el.tagName.toLowerCase() + "." + String(el.className?.baseVal ?? el.className).split(" ").slice(0, 4).join(".") + " « " + (el.textContent || "").trim().slice(0, 40) + " » → " + Math.round(el.getBoundingClientRect().right) + " px"),
  };
})()`;

const comptes = [], fichiers = [];
let chrome = null, problemes = 0;
try {
  const email = `test-largeur-${randomBytes(3).toString("hex")}@example.com`, password = randomBytes(12).toString("base64url");
  const { data: cree } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(cree.user.id);
  await admin.from("roles").insert({ user_id: cree.user.id, role: "administrateur", attribue_par: null });
  const eleve = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
  await eleve.auth.signInWithPassword({ email, password });
  await eleve.rpc("enregistrer_profil", { p_cpge: "insup", p_filiere: "bcpst1", p_nom: "Ouédraogo-Kaboré", p_prenom: "Marie-Clémentine",
    p_ine: "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join(""), p_charte: true });
  const f1 = `${randomUUID()}.pdf`, f2 = `${randomUUID()}.pdf`;
  for (const f of [f1, f2]) await eleve.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" });
  fichiers.push(f1, f2);
  // Titres et chapitre longs : les cas qui font déborder.
  const { data: chap } = await eleve.from("chapitres").insert({ matiere_id: "physique", nom: "Électromagnétisme dans les milieux conducteurs et propagation" }).select("id").single();
  const { data: d1 } = await eleve.from("documents").insert({ genre: "sujet", titre: "Concours_blanc_commun_thermodynamique_industrielle_INSUP_BCPST1_2025",
    cpge_id: "insup", filiere_id: "bcpst1", matiere_id: "physique", type_epreuve: "concours_blanc", annee_scolaire: "2025-2026",
    fichier_chemin: f1, fichier_taille: 4_812_000, fichier_pages: 12 }).select("id").single();
  let d2 = null;
  if (chap) ({ data: d2 } = await eleve.from("documents").insert({ genre: "exercice", titre: "Exercices corrigés sur les équations de Maxwell",
    cpge_id: "insup", filiere_id: "bcpst1", matiere_id: "physique", chapitre_id: chap.id, annee_scolaire: "2025-2026",
    fichier_chemin: f2, fichier_taille: 912_000, fichier_pages: 3 }).select("id").single());

  // Administrateur sans profil élève : Mon espace affiche son adresse e-mail (très longue ici).
  const email2 = `administration.bureau.des.classes.preparatoires.${randomBytes(3).toString("hex")}@example.com`;
  const { data: cree2 } = await admin.auth.admin.createUser({ email: email2, password, email_confirm: true });
  comptes.push(cree2.user.id);
  await admin.from("roles").insert({ user_id: cree2.user.id, role: "administrateur", attribue_par: null });

  chrome = await lancerChrome(site);
  const publiques = ["/", "/parcourir", "/parcourir?genre=exercice&matiere=physique", `/documents/${d1?.id}`, ...(d2 ? [`/documents/${d2.id}`] : []),
    "/charte", "/confidentialite", "/connexion", "/inscription", "/publier/merci", "/page-qui-n-existe-pas"];
  const connectees = ["/publier", "/mon-espace", "/mon-espace/profil", `/mon-espace/documents/${d1?.id}/modifier`, `/documents/${d1?.id}/signaler`,
    "/moderation", "/moderation/signalements", "/moderation/chapitres", "/moderation/comptes", "/moderation/comptes?q=Ou%C3%A9draogo", "/etat"];

  async function controler(chemin) {
    for (const w of LARGEURS) {
      await chrome.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: true });
      await chrome.aller(chemin);
      await chrome.attendreQue(`document.readyState === "complete" && !document.querySelector("[role=status][aria-label=Chargement]")`, 20000, chemin);
      await pause(500);
      const m = await chrome.js(MESURE);
      for (const e of m.internes) { problemes++; console.log(`CACHÉ   ${chemin} à ${w} px : ${e}`); }
      if (m.debord > 0 || m.elements.length) {
        problemes++;
        console.log(`DÉBORDE ${chemin} à ${w} px : ${m.debord} px de trop`);
        for (const e of m.elements) console.log(`        ${e}`);
      }
    }
    // CAPTURES=dossier : capture pleine page à 360 px, pour un contrôle à l'œil.
    if (process.env.CAPTURES) {
      await chrome.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
      await chrome.aller(chemin); await pause(1500);
      const r = await chrome.cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      writeFileSync(`${process.env.CAPTURES}/${chemin.replace(/[^a-z0-9]+/gi, "_").slice(0, 60) || "accueil"}.png`, Buffer.from(r.result.data, "base64"));
    }
    console.log(`vu      ${chemin}`);
  }
  for (const c of publiques) await controler(c);
  async function connecter(adresse) {
    await chrome.cdp("Network.clearBrowserCookies");
    await chrome.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await chrome.aller("/connexion");
    await chrome.attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
    await chrome.remplir('input[name="email"]', adresse);
    await chrome.remplir('input[name="mot_de_passe"]', password);
    await chrome.cliquerTexte("button", "Se connecter");
    await chrome.attendreQue(`location.pathname !== "/connexion"`, 20000, "connexion réussie");
  }
  await connecter(email);
  for (const c of connectees) await controler(c);
  await connecter(email2);
  for (const c of ["/mon-espace", "/moderation/comptes?q=administration.bureau"]) await controler(c);
} catch (e) {
  problemes++;
  console.log("ÉCHEC  erreur inattendue :", e.message);
} finally {
  await chrome?.fermer();
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  await admin.storage.from("documents").remove(fichiers);
  await admin.from("chapitres").delete().eq("nom", "Électromagnétisme dans les milieux conducteurs et propagation");
  const { count } = await admin.from("documents").select("*", { count: "exact", head: true });
  console.log(`\nNettoyage : compte et documents de test supprimés ; documents restants : ${count}`);
}
console.log(problemes ? `${problemes} cas de débordement` : "Aucune page ne déborde (320, 360, 390, 412 px)");
process.exit(problemes ? 1 : 0);
