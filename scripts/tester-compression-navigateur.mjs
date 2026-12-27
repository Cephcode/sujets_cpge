// Teste le module de compression dans un vrai navigateur (Google Chrome sans
// fenêtre) : ouvre /dev/compression pour chaque document de test-docs/, attend le
// résultat écrit sur le disque, puis ferme Chrome.
// Prérequis : `npx next dev -p 3129` lancé (la page de test n'existe qu'en développement).
// Lancement : node scripts/tester-compression-navigateur.mjs [http://localhost:3129] [fichier,fichier ...]
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const site = process.argv[2] ?? "http://localhost:3129";
const groupes = process.argv.slice(3).length
  ? process.argv.slice(3)
  : ["fiche_cours-evn.pdf", "PhysGenerale.pdf", "Devoir-Exams S1.pdf", "IMG_20260702_173950_023@-1639960084.jpg", "dev-exams PCSI 2024-2025.pdf"];
const ko = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} Mo` : `${(n / 1024).toFixed(0)} Ko`);

for (const groupe of groupes) {
  const base = groupe.split(",")[0].replace(/[^A-Za-z0-9]+/g, "-").slice(0, 30);
  const json = join("test-docs", "resultats", `navigateur-${base}.json`);
  rmSync(json, { force: true });
  const profil = mkdtempSync(join(tmpdir(), "chrome-test-"));
  const chrome = spawn("google-chrome", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    `--user-data-dir=${profil}`, `${site}/dev/compression?f=${encodeURIComponent(groupe)}`,
  ], { stdio: "ignore" });
  const debut = Date.now();
  while (!existsSync(json) && Date.now() - debut < 15 * 60 * 1000) await new Promise((r) => setTimeout(r, 1000));
  const ferme = new Promise((r) => chrome.once("exit", r));
  chrome.kill();
  await ferme;
  rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  if (!existsSync(json)) { console.log(`ÉCHEC  ${groupe} : aucun résultat après 15 minutes`); continue; }
  const r = JSON.parse(readFileSync(json, "utf8"));
  if (r.erreur) { console.log(`ÉCHEC  ${groupe} : ${r.erreur}`); continue; }
  const pdf = join("test-docs", "resultats", `navigateur-${base}.pdf`);
  console.log(`OK     ${groupe} : ${r.mode}, ${r.pages} p., ${ko(r.poidsAvant)} → ${ko(r.poidsApres)}` +
    ` (${ko(r.poidsApres / r.pages)}/p.)${r.original ? " [original gardé, déjà le plus léger]" : ""},` +
    ` vignette ${ko(r.apercu)}, ${(r.ms / 1000).toFixed(1)} s, PDF écrit : ${existsSync(pdf) ? ko(statSync(pdf).size) : "non"}`);
}
