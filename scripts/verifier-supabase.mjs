// Vérifie la connexion à Supabase sans jamais afficher de secret.
// Lancement : node --env-file=.env scripts/verifier-supabase.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;

let echecs = 0;
const ok = (msg) => console.log(`OK      ${msg}`);
const ko = (msg, err) => {
  echecs++;
  console.log(`ÉCHEC   ${msg}${err ? ` : ${err}` : ""}`);
};

for (const [nom, val] of Object.entries({
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SECRET_KEY: secret,
})) {
  if (!val) ko(`variable ${nom} manquante`);
}
if (echecs) process.exit(1);

// 1. Clé publique : l'API d'authentification répond et donne ses réglages.
try {
  const res = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: publishable },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const s = await res.json();
  ok("clé publique acceptée par l'API d'authentification");
  console.log(`        inscription par e-mail activée : ${s.external?.email ?? "?"}`);
  console.log(`        confirmation de l'e-mail désactivée : ${s.mailer_autoconfirm ?? "?"}`);
  console.log(`        connexion Google activée : ${s.external?.google ?? "?"}`);
  console.log(`        inscriptions fermées : ${s.disable_signup ?? "?"}`);
} catch (e) {
  ko("clé publique refusée par l'API d'authentification", e.message);
}

// 2. Clé publique : l'API de données répond (aucune table encore, une erreur
//    « table introuvable » prouve que la connexion et la clé fonctionnent).
const anon = createClient(url, publishable, { auth: { persistSession: false } });
{
  const { error } = await anon.from("_test_connexion").select("*").limit(1);
  if (!error) ok("API de données joignable avec la clé publique");
  else if (error.code === "PGRST205" || error.code === "42P01")
    ok("API de données joignable avec la clé publique (table de test absente, normal)");
  else ko("API de données avec la clé publique", `${error.code} ${error.message}`);
}

// 3. Clé secrète : accès administrateur (nombre d'utilisateurs et de buckets).
const admin = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
{
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) ko("clé secrète refusée par l'administration des comptes", error.message);
  else ok(`clé secrète acceptée (utilisateurs sur la 1re page : ${data.users.length})`);
}
{
  const { data, error } = await admin.storage.listBuckets();
  if (error) ko("liste des buckets avec la clé secrète", error.message);
  else ok(`stockage joignable (buckets : ${data.length}${data.length ? ` : ${data.map((b) => b.id).join(", ")}` : ""})`);
}

console.log(echecs ? `\n${echecs} test(s) en échec` : "\nTous les tests de connexion sont passés");
process.exit(echecs ? 1 : 0);
