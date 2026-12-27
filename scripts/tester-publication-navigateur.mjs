// Test de bout en bout de la page Publier dans Google Chrome (sans fenêtre),
// piloté par le protocole de débogage de Chrome (WebSocket natif de Node) :
// connexion, formulaire, choix des fichiers, compression, publication, puis
// vérification en base et dans le stockage. Élève de test temporaire (INE fictif),
// tout est supprimé à la fin.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/tester-publication-navigateur.mjs [http://localhost:3131]
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const SCAN = resolve("test-docs/Devoir-Exams S1.pdf");
const PHOTO = resolve("test-docs/IMG_20260702_173950_023@-1639960084.jpg");

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ Chrome
const profil = mkdtempSync(join(tmpdir(), "chrome-pub-"));
const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-first-run",
  "--remote-debugging-port=9333", `--user-data-dir=${profil}`, "about:blank"], { stdio: "ignore" });
let ws, id = 0;
const enAttente = new Map();
const consoleChrome = []; // erreurs et messages de la console, pour le diagnostic
async function connecter() {
  for (let i = 0; i < 50; i++) {
    try {
      const cibles = await (await fetch("http://127.0.0.1:9333/json/list")).json();
      const page = cibles.find((c) => c.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, e) => { ws.onopen = r; ws.onerror = e; });
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          if (d.id && enAttente.has(d.id)) { enAttente.get(d.id)(d); enAttente.delete(d.id); }
          if (d.method === "Runtime.exceptionThrown") consoleChrome.push("exception : " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).slice(0, 300));
          if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type))
            consoleChrome.push(`${d.params.type} : ` + d.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
          if (d.method === "Log.entryAdded" && d.params.entry.level === "error") consoleChrome.push("log : " + d.params.entry.text.slice(0, 300) + " " + (d.params.entry.url ?? ""));
        };
        return;
      }
    } catch { /* Chrome démarre */ }
    await attendre(200);
  }
  throw new Error("Chrome ne répond pas");
}
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enAttente.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expression) {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "erreur JS");
  return r.result?.result?.value;
}
async function attendreQue(expression, delaiMs, libelle) {
  const debut = Date.now();
  let dernier = 0;
  while (Date.now() - debut < delaiMs) {
    if (await js(expression).catch(() => false)) return true;
    if (process.env.DIAGNOSTIC && Date.now() - dernier > 10000) {
      dernier = Date.now();
      const t = await js(`[...document.querySelectorAll("section")].map((s) => s.innerText.replace(/\\s+/g, " ")).filter((x) => x.includes("Fichiers")).join(" ").slice(0, 400)`).catch((e) => e.message);
      console.log(`       [${Math.round((Date.now() - debut) / 1000)} s] ${t}`);
    }
    await attendre(500);
  }
  throw new Error(`délai dépassé : ${libelle}`);
}
const aller = async (chemin) => { await cdp("Page.navigate", { url: site + chemin }); await attendre(800); };
// Remplit un champ contrôlé par React (setter natif + événement).
const remplir = (selecteur, valeur, evenement = "input") => js(`(() => {
  const el = document.querySelector(${JSON.stringify(selecteur)});
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(valeur)});
  el.dispatchEvent(new Event(${JSON.stringify(evenement)}, { bubbles: true }));
  return el.value;
})()`);
const cliquerTexte = (balise, texte) => js(`(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(balise)})].find((b) => b.textContent.includes(${JSON.stringify(texte)}));
  if (!el) throw new Error("introuvable : " + ${JSON.stringify(texte)}); el.click(); return true;
})()`);
async function choisirFichiers(index, chemins) {
  const { result: doc } = await cdp("DOM.getDocument", { depth: -1 });
  const { result } = await cdp("DOM.querySelectorAll", { nodeId: doc.root.nodeId, selector: 'input[type="file"]' });
  await cdp("DOM.setFileInputFiles", { nodeId: result.nodeIds[index], files: chemins });
}

// ------------------------------------------------------------ Test
const email = `test-publication-${randomBytes(3).toString("hex")}@example.com`;
const motDePasse = randomBytes(12).toString("base64url");
let userId = null;
const titres = { sujet: `DS test ${randomBytes(2).toString("hex")}`, exo: `Exercice test ${randomBytes(2).toString("hex")}` };
const chapitreNom = `Optique de test ${randomBytes(2).toString("hex")}`;

try {
  const cree = await admin.auth.admin.createUser({ email, password: motDePasse, email_confirm: true });
  userId = cree.data.user.id;
  const eleve = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  await eleve.auth.signInWithPassword({ email, password: motDePasse });
  const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
  await eleve.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Test", p_prenom: "Publication", p_ine: ine, p_charte: true });

  await connecter();
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("DOM.enable"); await cdp("Log.enable");

  // Connexion par le formulaire.
  await aller("/connexion");
  await attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "formulaire de connexion");
  await remplir('input[name="email"]', email);
  await remplir('input[name="mot_de_passe"]', motDePasse);
  await cliquerTexte("button", "Se connecter");
  await attendreQue(`location.pathname === "/"`, 20000, "retour à l'accueil");
  verifier(true, "connexion par le formulaire");

  // --- 1. Sujet complet : scan + photo en corrigé.
  await aller("/publier");
  await attendreQue(`!!document.querySelector('input[type="file"]')`, 20000, "page Publier");
  verifier(await js(`document.querySelector("select").value`) === "epo", "la CPGE est reprise du profil (EPO)");
  await remplir('input[placeholder^="Ex. : Concours"]', titres.sujet);
  const selects = `[...document.querySelectorAll("select")]`;
  await js(`(() => { const s = ${selects}; const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("change", { bubbles: true })); };
    set(s[1], "mpsi"); set(s[2], "maths"); set(s[3], "ds"); return true; })()`);
  await remplir('input[placeholder="Ex. : 2025-2026"]', "2025");
  verifier(await js(`document.querySelector('input[placeholder="Ex. : 2025-2026"]').value`) === "2025-2026", "l'année « 2025 » est complétée en « 2025-2026 »");
  // Un champ de fichier disparaît dès qu'il est utilisé (remplacé par la
  // progression) : on remplit d'abord le 2e (corrigé), puis celui qui reste (sujet).
  await choisirFichiers(1, [PHOTO]);
  await choisirFichiers(0, [SCAN]);
  await attendreQue(`[...document.querySelectorAll("a")].filter((a) => a.textContent.includes("Vérifier le PDF")).length === 2`, 90000, "compression des deux fichiers");
  const resume = await js(`[...document.querySelectorAll("span")].filter((s) => /page.* · /.test(s.textContent)).map((s) => s.textContent).join(" | ")`);
  verifier(true, "les deux fichiers sont compressés, aperçu et poids affichés", resume);
  await js(`document.querySelector('input[type="checkbox"]').click()`);
  await cliquerTexte("button", "Publier");
  await attendreQue(`location.pathname === "/publier/merci"`, 120000, "page de confirmation");
  verifier(true, "publication réussie, page « Merci »");

  const { data: docs } = await admin.from("documents").select("*").eq("auteur_id", userId).eq("titre", titres.sujet);
  const d = docs?.[0];
  verifier(d && d.genre === "sujet" && d.cpge_id === "epo" && d.filiere_id === "mpsi" && d.matiere_id === "maths"
    && d.type_epreuve === "ds" && d.annee_scolaire === "2025-2026" && d.statut === "publie" && d.fichier_pages === 22 && d.corrige_chemin,
    "en base : sujet avec toutes ses informations, corrigé compris", d ? `${(d.fichier_taille / 1024).toFixed(0)} Ko + corrigé ${(d.corrige_taille / 1024).toFixed(0)} Ko` : "absent");
  if (d) {
    for (const [nom, chemin] of [["sujet", d.fichier_chemin], ["corrigé", d.corrige_chemin]]) {
      const r = await fetch(`${url}/storage/v1/object/public/documents/${chemin}`);
      const debut = new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5));
      verifier(r.ok && debut === "%PDF-", `le ${nom} est lisible par son lien public et c'est un vrai PDF`);
    }
    const v = d.apercu_chemin ? await fetch(`${url}/storage/v1/object/public/apercus/${d.apercu_chemin}`) : null;
    const octets = v?.ok ? new Uint8Array(await v.arrayBuffer()) : new Uint8Array();
    const sig = new TextDecoder().decode(octets.slice(0, 12));
    verifier(v?.ok && sig.startsWith("RIFF") && sig.slice(8, 12) === "WEBP", "la vignette WebP est enregistrée et lisible publiquement",
      `${(octets.length / 1024).toFixed(0)} Ko`);
  }

  // --- 2. Exercice avec création de chapitre.
  await aller("/publier");
  await attendreQue(`!!document.querySelector('input[type="file"]')`, 20000, "page Publier");
  await cliquerTexte("button", "Un exercice seul");
  await remplir('input[placeholder^="Ex. : Rayon"]', titres.exo);
  await js(`(() => { const s = [...document.querySelectorAll("select")]; const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("change", { bubbles: true })); };
    set(s[1], "mpsi"); set(s[2], "physique"); return true; })()`);
  await remplir('input[placeholder="Ex. : 2025-2026"]', "2024-2025");
  await attendreQue(`!!document.querySelector('input[placeholder="Tapez le nom du chapitre"]')`, 10000, "champ chapitre");
  await remplir('input[placeholder="Tapez le nom du chapitre"]', chapitreNom);
  await cliquerTexte("button", "Créer le chapitre");
  await attendreQue(`document.body.textContent.includes("Chapitre choisi") || document.body.textContent.includes("Vouliez-vous dire")`, 15000, "création du chapitre");
  if (await js(`document.body.textContent.includes("Vouliez-vous dire")`)) await cliquerTexte("button", "Non, créer");
  await attendreQue(`document.body.textContent.includes("Chapitre choisi")`, 15000, "chapitre choisi");
  verifier(true, "chapitre créé et choisi depuis le formulaire");
  await choisirFichiers(0, [PHOTO]);
  await attendreQue(`[...document.querySelectorAll("a")].some((a) => a.textContent.includes("Vérifier le PDF"))`, 120000, "compression");
  await js(`document.querySelector('input[type="checkbox"]').click()`);
  await cliquerTexte("button", "Publier");
  await attendreQue(`location.pathname === "/publier/merci"`, 120000, "page de confirmation");
  const { data: exos } = await admin.from("documents").select("genre, chapitre_id, type_epreuve, chapitres(nom, verifie, cree_par)").eq("auteur_id", userId).eq("titre", titres.exo);
  const e = exos?.[0];
  verifier(e && e.genre === "exercice" && e.type_epreuve === null && e.chapitres?.nom === chapitreNom && e.chapitres.verifie === false && e.chapitres.cree_par === userId,
    "en base : exercice rattaché au nouveau chapitre (à vérifier, créé par l'élève)");

  // --- 3. Erreur de saisie : publication sans fichier refusée côté formulaire.
  await aller("/publier");
  await attendreQue(`!!document.querySelector('input[type="file"]')`, 20000, "page Publier");
  await remplir('input[placeholder^="Ex. : Concours"]', "Sans fichier");
  await cliquerTexte("button", "Publier");
  await attendreQue(`!!document.querySelector('[role="alert"]')`, 5000, "message d'erreur");
  verifier(true, "publication incomplète refusée avec un message", await js(`document.querySelector('[role="alert"]').textContent`));
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
  try {
    console.log("       page actuelle :", await js("location.href"), "|", await js(`(document.querySelector('[role="alert"]')?.textContent ?? "")`));
    console.log("       progression affichée :", await js(`[...document.querySelectorAll('[aria-live="polite"]')].map((e) => e.textContent).join(" | ")`));
  } catch {}
  for (const l of consoleChrome.slice(-15)) console.log("       console Chrome →", l);
} finally {
  try { ws?.close(); } catch {}
  const ferme = new Promise((r) => chrome.once("exit", r));
  chrome.kill(); await ferme;
  rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  if (userId) {
    const { data: docs } = await admin.from("documents").select("fichier_chemin, corrige_chemin, apercu_chemin, chapitre_id").eq("auteur_id", userId);
    const apercus = (docs ?? []).map((x) => x.apercu_chemin).filter(Boolean);
    const fichiers = (docs ?? []).flatMap((x) => [x.fichier_chemin, x.corrige_chemin]).filter(Boolean);
    await admin.auth.admin.deleteUser(userId); // supprime aussi les documents (cascade)
    if (fichiers.length) await admin.storage.from("documents").remove(fichiers);
    if (apercus.length) await admin.storage.from("apercus").remove(apercus);
    await admin.from("chapitres").delete().eq("nom", chapitreNom);
    // Fichiers envoyés par le compte mais non rattachés (publication ratée) :
    const { data: orphelins } = await admin.storage.from("documents").list("", { limit: 1000 });
    const restants = (orphelins ?? []).length;
    console.log(`\nNettoyage : compte, ${docs?.length ?? 0} document(s) et ${fichiers.length} fichier(s) supprimés ; fichiers restants dans le bucket : ${restants}`);
  }
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests de publication sont passés");
process.exit(echecs ? 1 : 0);
