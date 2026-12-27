// Teste les pages de connexion en envoyant les vrais formulaires, comme un navigateur
// sans JavaScript (les formulaires Next.js fonctionnent sans JS). Crée un compte de
// test temporaire par la page d'inscription, puis le supprime. N'affiche aucun jeton.
// Lancement (site lancé avec `npm run build && npx next start -p 3128`) :
//   node --env-file=.env scripts/verifier-connexion.mjs http://localhost:3128
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const site = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};

// Cookies en mémoire, comme un navigateur.
const jar = new Map();
const enteteCookies = () => [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
function retenirCookies(res) {
  for (const c of res.headers.getSetCookie()) {
    const [paire, ...attrs] = c.split(";");
    const i = paire.indexOf("=");
    const nom = paire.slice(0, i).trim(), valeur = paire.slice(i + 1);
    const expire = attrs.some((a) => /max-age=0\b/i.test(a)) || valeur === "";
    if (expire) jar.delete(nom); else jar.set(nom, valeur);
  }
}
const sessionPresente = () => [...jar.keys()].some((n) => /^sb-.*-auth-token/.test(n));

const decoder = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// Extrait les formulaires d'une page : champs cachés et noms des champs visibles.
function formulaires(html) {
  return [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => {
    const champs = {};
    for (const i of m[1].matchAll(/<input([^>]*)>/g)) {
      const nom = i[1].match(/name="([^"]*)"/)?.[1];
      const val = i[1].match(/value="([^"]*)"/)?.[1] ?? "";
      if (nom) champs[decoder(nom)] = decoder(val);
    }
    return { champs, texte: m[1] };
  });
}
async function ouvrir(chemin) {
  const res = await fetch(site + chemin, { headers: { cookie: enteteCookies() }, redirect: "manual" });
  retenirCookies(res);
  return { res, html: await res.text() };
}
async function envoyer(chemin, form, valeurs) {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...form.champs, ...valeurs })) fd.append(k, v);
  const res = await fetch(site + chemin, { method: "POST", body: fd, headers: { cookie: enteteCookies() }, redirect: "manual" });
  retenirCookies(res);
  return { res, html: await res.text() };
}

const email = `test-connexion-${randomBytes(3).toString("hex")}@example.com`;
const motDePasse = randomBytes(12).toString("base64url");
try {
  // 1. Inscription par la page /inscription.
  let p = await ouvrir("/inscription");
  let form = formulaires(p.html).find((f) => "mot_de_passe" in f.champs);
  verifier(p.res.status === 200 && form, "la page /inscription contient le formulaire e-mail");
  let r = await envoyer("/inscription", form, { email, mot_de_passe: "court" });
  verifier(r.html.includes("Mot de passe trop court") && !sessionPresente(), "mot de passe trop court refusé, avec message en français");
  r = await envoyer("/inscription", form, { email: email.toUpperCase(), mot_de_passe: motDePasse });
  verifier([303, 307].includes(r.res.status) && r.res.headers.get("location") === "/profil" && sessionPresente(),
    "inscription réussie : session ouverte sans e-mail de confirmation, puis étape 2 (/profil)", `HTTP ${r.res.status}`);

  // 2. L'accueil voit la session.
  p = await ouvrir("/");
  // (la barre du bas affiche toujours « Mon espace » : on teste le lien « Se connecter » de l'en-tête)
  verifier(!p.html.includes('href="/connexion"'), "l'accueil reconnaît la session (plus de lien « Se connecter »)");

  // 3. Le même e-mail ne peut pas être réinscrit.
  const sauvegarde = new Map(jar); jar.clear();
  p = await ouvrir("/inscription");
  form = formulaires(p.html).find((f) => "mot_de_passe" in f.champs);
  r = await envoyer("/inscription", form, { email, mot_de_passe: motDePasse });
  verifier(r.html.includes("Un compte existe déjà"), "réinscription avec la même adresse refusée, avec message clair");
  jar.clear(); for (const [k, v] of sauvegarde) jar.set(k, v);

  // 4. Déconnexion (bouton de la page /profil : ce compte n'a pas encore de profil élève).
  p = await ouvrir("/profil");
  form = formulaires(p.html).find((f) => f.texte.includes("Se déconnecter"));
  r = await envoyer("/profil", form, {});
  verifier(!sessionPresente(), "déconnexion : cookies de session effacés", `HTTP ${r.res.status}`);
  p = await ouvrir("/");
  verifier(p.html.includes('href="/connexion"'), "l'accueil propose de nouveau « Se connecter »");

  // 5. Connexion : mauvais puis bon mot de passe.
  p = await ouvrir("/connexion");
  form = formulaires(p.html).find((f) => "mot_de_passe" in f.champs);
  r = await envoyer("/connexion", form, { email, mot_de_passe: "mauvais-mot-de-passe" });
  verifier(r.html.includes("Adresse e-mail ou mot de passe incorrect") && !sessionPresente(), "mauvais mot de passe refusé, avec message en français");
  r = await envoyer("/connexion", form, { email, mot_de_passe: motDePasse, suivant: "/confidentialite" });
  verifier([303, 307].includes(r.res.status) && r.res.headers.get("location") === "/profil?suivant=%2Fconfidentialite" && sessionPresente(),
    "bonne connexion : session ouverte ; sans profil, passage par /profil puis la page demandée", r.res.headers.get("location") ?? "");
  r = await envoyer("/connexion", form, { email, mot_de_passe: motDePasse, suivant: "https://pirate.example" });
  verifier(r.res.headers.get("location")?.startsWith("/") || r.res.headers.get("location")?.startsWith(site), "une adresse de retour extérieure est ignorée", r.res.headers.get("location") ?? "");

  // 6. Départ vers Google.
  jar.clear();
  p = await ouvrir("/connexion");
  form = formulaires(p.html).find((f) => f.texte.includes("Continuer avec Google"));
  r = await envoyer("/connexion", form, {});
  const loc = r.res.headers.get("location") ?? "";
  const u = loc ? new URL(loc) : null;
  const retour = u ? new URL(u.searchParams.get("redirect_to") ?? "http://x") : null;
  verifier(u?.host.endsWith(".supabase.co") && u.pathname === "/auth/v1/authorize" && u.searchParams.get("provider") === "google",
    "« Continuer avec Google » renvoie vers Supabase / Google", u ? u.host + u.pathname : `HTTP ${r.res.status}`);
  verifier(retour?.origin === site && retour.pathname === "/auth/callback" && u.searchParams.get("code_challenge"),
    "adresse de retour = /auth/callback de ce site, flux PKCE (code_challenge)", retour?.href ?? "");
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  const { data } = await admin.auth.admin.listUsers();
  const u = data?.users.find((x) => x.email === email);
  if (u) await admin.auth.admin.deleteUser(u.id);
  console.log(`\nNettoyage : compte de test ${u ? "supprimé" : "absent"}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : `Tous les tests de connexion sont passés (${site})`);
process.exit(echecs ? 1 : 0);
