// Pilotage de Google Chrome sans fenêtre par son protocole de débogage
// (WebSocket natif de Node, aucune dépendance), pour les tests de bout en bout.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

export async function lancerChrome(site, { port = 9334 } = {}) {
  const profil = mkdtempSync(join(tmpdir(), "chrome-e2e-"));
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-first-run",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, "about:blank"], { stdio: "ignore" });
  let ws, id = 0;
  const enAttente = new Map();
  const consoleChrome = [];

  for (let i = 0; i < 50 && !ws; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((c) => c.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, e) => { ws.onopen = r; ws.onerror = e; });
      }
    } catch { /* Chrome démarre */ }
    if (!ws) await attendre(200);
  }
  if (!ws) throw new Error("Chrome ne répond pas");

  const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enAttente.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && enAttente.has(d.id)) { enAttente.get(d.id)(d); enAttente.delete(d.id); }
    // Fenêtres « confirm() » : acceptées automatiquement.
    if (d.method === "Page.javascriptDialogOpening") cdp("Page.handleJavaScriptDialog", { accept: true });
    if (d.method === "Runtime.exceptionThrown") consoleChrome.push("exception : " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).slice(0, 300));
    if (d.method === "Log.entryAdded" && d.params.entry.level === "error") consoleChrome.push("log : " + d.params.entry.text.slice(0, 300));
  };
  await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("DOM.enable"); await cdp("Log.enable");

  async function js(expression) {
    const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "erreur JS");
    return r.result?.result?.value;
  }
  async function attendreQue(expression, delaiMs, libelle) {
    const debut = Date.now();
    while (Date.now() - debut < delaiMs) { if (await js(expression).catch(() => false)) return true; await attendre(400); }
    throw new Error(`délai dépassé : ${libelle}`);
  }
  return {
    cdp, js, attendreQue, consoleChrome,
    aller: async (chemin) => { await cdp("Page.navigate", { url: site + chemin }); await attendre(700); },
    // Remplit un champ contrôlé par React (setter natif + événement).
    remplir: (selecteur, valeur, evenement) => js(`(() => {
      const el = document.querySelector(${JSON.stringify(selecteur)});
      if (!el) throw new Error("champ introuvable : " + ${JSON.stringify(selecteur)});
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(valeur)});
      el.dispatchEvent(new Event(${JSON.stringify(evenement ?? "")} || (el instanceof HTMLSelectElement ? "change" : "input"), { bubbles: true }));
      return el.value;
    })()`),
    cliquerTexte: (balise, texte) => js(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(balise)})].find((b) => (b.textContent + (b.getAttribute("aria-label") ?? "")).includes(${JSON.stringify(texte)}));
      if (!el) throw new Error("introuvable : " + ${JSON.stringify(texte)}); el.click(); return true;
    })()`),
    texte: () => js("document.body.innerText"),
    async fermer() {
      try { ws.close(); } catch { /* déjà fermé */ }
      const ferme = new Promise((r) => chrome.once("exit", r));
      chrome.kill(); await ferme;
      rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    },
  };
}
