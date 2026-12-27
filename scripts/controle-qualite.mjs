// Contrôle qualité (étape 15) dans Chrome, au format téléphone (390 px) :
// accessibilité de base, poids réellement téléchargé, vitesse sur « 3G lente »
// simulée (500 kbit/s, 400 ms). Crée un élève et un document de test, puis supprime tout.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/controle-qualite.mjs [http://localhost:3131]
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { lancerChrome } from "./outils-chrome.mjs";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
let alertes = 0;
const ko = (n) => `${Math.round(n / 1024)} Ko`;

// Vérifications d'accessibilité exécutées dans la page.
const AUDIT = `(() => {
  const nom = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.querySelector("img[alt]")?.alt || "").trim();
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const p = [];
  if (document.documentElement.lang !== "fr") p.push("langue de la page différente de « fr »");
  const h1 = document.querySelectorAll("h1").length;
  if (h1 !== 1) p.push(h1 + " titre(s) principal(aux) h1 au lieu de 1");
  for (const el of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
    if (!visible(el) && el.type !== "file") continue;
    const ok = el.getAttribute("aria-label") || el.closest("label") || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.getAttribute("aria-labelledby");
    if (!ok) p.push("champ sans libellé : " + (el.name || el.type || el.tagName));
  }
  for (const el of document.querySelectorAll("button, a[href]")) {
    if (!visible(el)) continue;
    if (!nom(el)) p.push("élément cliquable sans nom : " + el.outerHTML.slice(0, 80));
    const r = el.getBoundingClientRect();
    if (r.height < 24 && el.closest("nav, header, main") && !el.closest("p, li, dd, span")) p.push("zone à toucher petite (" + Math.round(r.height) + " px) : " + nom(el).slice(0, 30));
  }
  for (const img of document.querySelectorAll("img")) if (!img.hasAttribute("alt")) p.push("image sans attribut alt : " + img.src.slice(-40));
  return [...new Set(p)];
})()`;

async function mesurer(chrome, chemin, { lent = true, cache = false } = {}) {
  const { cdp, js, attendreQue } = chrome;
  await cdp("Network.enable");
  await cdp("Network.setCacheDisabled", { cacheDisabled: !cache });
  await cdp("Network.emulateNetworkConditions", lent
    ? { offline: false, latency: 400, downloadThroughput: 500_000 / 8, uploadThroughput: 250_000 / 8 }
    : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await cdp("Page.navigate", { url: site + chemin });
  await attendreQue(`document.readyState === "complete"`, 120000, `chargement de ${chemin}`);
  await new Promise((r) => setTimeout(r, 800));
  return js(`(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const res = performance.getEntriesByType("resource");
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const total = (nav?.transferSize ?? 0) + res.reduce((s, r) => s + (r.transferSize || 0), 0);
    return { fcp: Math.round(fcp), charge: Math.round(nav.loadEventEnd), octets: total, js: res.filter((r) => r.initiatorType === "script").reduce((s, r) => s + (r.transferSize || 0), 0), images: res.filter((r) => r.initiatorType === "img").reduce((s, r) => s + (r.transferSize || 0), 0) };
  })()`);
}

const comptes = [], fichiers = [];
let chrome = null;
try {
  // Un élève et un document de test, pour la fiche et les pages connectées.
  const email = `test-qualite-${randomBytes(3).toString("hex")}@example.com`, password = randomBytes(12).toString("base64url");
  const { data: cree } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(cree.user.id);
  const eleve = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
  await eleve.auth.signInWithPassword({ email, password });
  await eleve.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Test", p_prenom: "Qualité",
    p_ine: "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join(""), p_charte: true });
  const f = `${randomUUID()}.pdf`, a = `${randomUUID()}.webp`;
  await eleve.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" });
  await eleve.storage.from("apercus").upload(a, await sharp({ create: { width: 300, height: 424, channels: 3, background: "#fff" } }).webp().toBuffer(), { contentType: "image/webp" });
  fichiers.push(f, a);
  const { data: doc } = await eleve.from("documents").insert({ genre: "sujet", titre: "DS de contrôle qualité", cpge_id: "epo", filiere_id: "mpsi",
    matiere_id: "maths", type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: f, fichier_taille: 2048, fichier_pages: 4, apercu_chemin: a }).select("id").single();

  chrome = await lancerChrome(site);
  await chrome.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  const publiques = ["/", "/parcourir", `/documents/${doc.id}`, "/charte", "/confidentialite", "/connexion", "/inscription"];
  const connectees = ["/publier", "/mon-espace", "/mon-espace/profil"];
  console.log("Page                         | 1re visite 3G lente : affichage / chargé / poids (dont JS, images) | visite suivante (cache) | accessibilité");
  async function controler(chemin) {
    const premiere = await mesurer(chrome, chemin, { lent: true, cache: false });
    const problemes = await chrome.js(AUDIT);
    const suivante = await mesurer(chrome, chemin, { lent: true, cache: true });
    alertes += problemes.length;
    console.log(`${chemin.slice(0, 28).padEnd(28)} | ${(premiere.fcp / 1000).toFixed(1)} s / ${(premiere.charge / 1000).toFixed(1)} s / ${ko(premiere.octets)} (JS ${ko(premiere.js)}, images ${ko(premiere.images)}) | ${(suivante.charge / 1000).toFixed(1)} s, ${ko(suivante.octets)} | ${problemes.length ? "À REVOIR" : "OK"}`);
    for (const p of problemes) console.log(`       → ${p}`);
  }
  for (const c of publiques) await controler(c);

  // Pages connectées (connexion sans limitation de débit).
  await chrome.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await chrome.aller("/connexion");
  await chrome.attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
  await chrome.remplir('input[name="email"]', email);
  await chrome.remplir('input[name="mot_de_passe"]', password);
  await chrome.cliquerTexte("button", "Se connecter");
  await chrome.attendreQue(`location.pathname === "/"`, 20000, "accueil");
  for (const c of connectees) await controler(c);
} catch (e) {
  alertes++;
  console.log("ÉCHEC  erreur inattendue :", e.message);
} finally {
  await chrome?.fermer();
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  await admin.storage.from("documents").remove(fichiers);
  await admin.storage.from("apercus").remove(fichiers);
  const { count } = await admin.from("documents").select("*", { count: "exact", head: true });
  console.log(`\nNettoyage : compte et document de test supprimés ; documents restants : ${count}`);
}
console.log(alertes ? `${alertes} point(s) à revoir` : "Aucun problème d'accessibilité détecté");
process.exit(0);
