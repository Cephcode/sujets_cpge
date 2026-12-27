// Vérifie que le serveur lit la session Supabase transmise par les cookies.
// Crée un compte de test temporaire ADMINISTRATEUR (la page /etat leur est réservée
// depuis l'étape 15), le connecte comme le ferait le navigateur (cookies
// @supabase/ssr), ouvre /etat avec puis sans ces cookies, puis supprime le compte.
// N'affiche aucun jeton.
// Lancement : node --env-file=.env scripts/verifier-session.mjs [adresse du site]
//   ex. node --env-file=.env scripts/verifier-session.mjs http://localhost:3000
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const site = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Cookies en mémoire, comme ceux d'un navigateur.
const jar = new Map();
const supabase = createServerClient(url, pub, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});

let echecs = 0;
const verifier = (ok, libelle) => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}`);
};
async function sessionVue(cookie) {
  const r = await fetch(`${site}/etat`, { headers: cookie ? { cookie } : {} });
  const html = await r.text();
  const introuvable = html.includes("Page introuvable");
  return { http: r.status, session: html.match(/data-session="([^"]+)"/)?.[1] ?? (introuvable ? "page introuvable" : "?") };
}

let id = null;
try {
  const email = `test-session-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const cree = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (cree.error) throw new Error(`création du compte : ${cree.error.message}`);
  id = cree.data.user.id;
  await admin.from("roles").insert({ user_id: id, role: "administrateur", attribue_par: null });

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`connexion : ${error.message}`);
  verifier(jar.size > 0, `cookies de session produits (${jar.size} cookie(s), noms : ${[...jar.keys()].map((n) => n.replace(/[a-z]{20}/, "<ref>")).join(", ")})`);

  const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  const avec = await sessionVue(cookie);
  verifier(avec.http === 200 && avec.session === "connecté", `avec les cookies, le serveur voit « ${avec.session} » (HTTP ${avec.http})`);

  const sans = await sessionVue(null);
  verifier(sans.session === "page introuvable", `sans cookie, /etat est fermé (« ${sans.session} »)`);

  const faux = await sessionVue([...jar.keys()].map((n) => `${n}=jeton-invalide`).join("; "));
  verifier(faux.session === "page introuvable", `avec des cookies falsifiés, la session est refusée (« ${faux.session} »)`);
} catch (e) {
  verifier(false, `erreur inattendue : ${e.message}`);
} finally {
  if (id) {
    const d = await admin.auth.admin.deleteUser(id);
    console.log(`\nNettoyage : compte de test ${d.error ? "NON supprimé : " + d.error.message : "supprimé"}`);
  }
}
console.log(echecs ? `${echecs} test(s) en échec` : `Tous les tests de session sont passés (${site})`);
process.exit(echecs ? 1 : 0);
