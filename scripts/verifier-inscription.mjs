// Teste le parcours d'inscription complet (étape 5) avec les vrais formulaires :
// compte par e-mail → /profil → profil élève → accueil. Deux comptes de test
// temporaires, INE fictifs, supprimés à la fin.
// Lancement : node --env-file=.env scripts/verifier-inscription.mjs http://localhost:3128
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { creerNavigateur, destination } from "./outils-formulaires.mjs";

const site = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const ineFictif = () => "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
const nouvelEmail = (n) => `test-inscription-${n}-${randomBytes(3).toString("hex")}@example.com`;
const emails = [];

async function inscrire(nav, email, motDePasse) {
  const p = await nav.ouvrir("/inscription");
  const form = nav.formulaires(p.html).find((f) => "mot_de_passe" in f.champs);
  return nav.envoyer("/inscription", form, { email, mot_de_passe: motDePasse });
}
async function formulaireProfil(nav) {
  const p = await nav.ouvrir("/profil");
  return { page: p, form: nav.formulaires(p.html).find((f) => "ine" in f.champs) };
}
const profilValide = (ine) => ({ cpge: "epo", filiere: "mpsi", nom: " Kaboré ", prenom: "Issa", ine, charte: "on" });

try {
  const nav = creerNavigateur(site);

  // 1. /profil sans être connecté.
  let r = await nav.ouvrir("/profil");
  verifier(destination(r)?.includes("/connexion?suivant=%2Fprofil"), "sans compte, /profil renvoie vers la connexion", destination(r) ?? `HTTP ${r.res.status}`);

  // 2. Inscription → /profil.
  const email1 = nouvelEmail("a"), mdp = randomBytes(12).toString("base64url");
  emails.push(email1);
  r = await inscrire(nav, email1, mdp);
  verifier(r.res.headers.get("location") === "/profil", "après l'inscription, l'élève arrive sur /profil (étape 2)", r.res.headers.get("location") ?? "");

  // 3. Contenu de la page.
  let { page, form } = await formulaireProfil(nav);
  const logos = ["epo", "2ie", "insup", "menapln"].every((id) => page.html.includes(`/cpge/${id}.webp`));
  verifier(page.res.status === 200 && form && logos && page.html.includes("Étape 2 sur 2"),
    "la page /profil affiche les 4 CPGE avec leurs logos, la filière et l'INE");
  r = await nav.ouvrir("/");
  verifier(r.html.includes("Terminez votre inscription"), "l'accueil propose « Terminez votre inscription »");

  // 4. Erreurs de saisie.
  const ine1 = ineFictif();
  r = await nav.envoyer("/profil", form, { ...profilValide("N123"), });
  verifier(r.html.includes("suivie de 11 chiffres") && r.html.includes("Kaboré"), "INE mal formé refusé, saisie conservée");
  r = await nav.envoyer("/profil", form, { ...profilValide(ine1), cpge: "menapln", filiere: "pc" });
  verifier(r.html.includes("Cette filière n&#x27;existe pas dans cette CPGE") || r.html.includes("Cette filière n'existe pas dans cette CPGE"),
    "combinaison MENAPLN + PC refusée (envoi forcé)");
  r = await nav.envoyer("/profil", form, { ...profilValide(ine1), charte: undefined });
  verifier(r.html.includes("accepter la charte"), "charte non cochée refusée");

  // 5. Profil valide (INE tapé avec espaces et en minuscule).
  const saisie = `n ${ine1.slice(1, 4)} ${ine1.slice(4, 8)} ${ine1.slice(8)}`;
  r = await nav.envoyer("/profil", form, profilValide(saisie));
  verifier([303, 307].includes(r.res.status) && r.res.headers.get("location") === "/", "profil enregistré, retour à l'accueil", `HTTP ${r.res.status} ${r.res.headers.get("location") ?? ""}`);
  const { data: users } = await admin.auth.admin.listUsers();
  const u1 = users.users.find((u) => u.email === email1);
  const [{ data: prof }, { data: priv }] = await Promise.all([
    admin.from("profils").select("*").eq("id", u1.id).single(),
    admin.from("profils_prives").select("ine").eq("id", u1.id).single(),
  ]);
  verifier(prof?.nom === "Kaboré" && prof?.cpge_id === "epo" && prof?.filiere_id === "mpsi" && priv?.ine === ine1,
    "en base : profil correct et INE nettoyé (N + 11 chiffres)");
  r = await nav.ouvrir("/");
  verifier(!r.html.includes("Terminez votre inscription") && !r.html.includes(ine1), "l'accueil ne propose plus l'inscription et n'affiche jamais l'INE");
  r = await nav.ouvrir("/profil");
  verifier(destination(r) === "/" || destination(r)?.endsWith(site + "/"), "/profil, une fois le profil complet, renvoie vers l'accueil", destination(r) ?? `HTTP ${r.res.status}`);

  // 6. Reconnexion : profil complet → accueil directement.
  let p = await nav.ouvrir("/mon-espace");
  await nav.envoyer("/mon-espace", nav.formulaires(p.html).find((f) => f.texte.includes("Se déconnecter")), {});
  p = await nav.ouvrir("/connexion");
  r = await nav.envoyer("/connexion", nav.formulaires(p.html).find((f) => "mot_de_passe" in f.champs), { email: email1, mot_de_passe: mdp });
  verifier(r.res.headers.get("location") === "/", "reconnexion d'un élève au profil complet : accueil directement", r.res.headers.get("location") ?? "");

  // 7. Second compte : même INE refusé ; sans profil, la connexion mène à /profil.
  const nav2 = creerNavigateur(site);
  const email2 = nouvelEmail("b");
  emails.push(email2);
  await inscrire(nav2, email2, mdp);
  ({ form } = await formulaireProfil(nav2));
  r = await nav2.envoyer("/profil", form, profilValide(ine1));
  verifier(r.html.includes("Cet INE est déjà utilisé par un autre compte"), "même INE refusé pour un second compte, sans révéler à qui il appartient");
  p = await nav2.ouvrir("/profil");
  await nav2.envoyer("/profil", nav2.formulaires(p.html).find((f) => f.texte.includes("Se déconnecter")), {});
  p = await nav2.ouvrir("/connexion");
  r = await nav2.envoyer("/connexion", nav2.formulaires(p.html).find((f) => "mot_de_passe" in f.champs), { email: email2, mot_de_passe: mdp });
  verifier(r.res.headers.get("location") === "/profil", "connexion d'un compte sans profil : renvoyé vers /profil", r.res.headers.get("location") ?? "");
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  const { data } = await admin.auth.admin.listUsers();
  let n = 0;
  for (const u of data?.users ?? []) if (emails.includes(u.email)) { await admin.auth.admin.deleteUser(u.id); n++; }
  const { count } = await admin.from("profils").select("*", { count: "exact", head: true });
  console.log(`\nNettoyage : ${n} compte(s) de test supprimé(s), profils restants : ${count}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : `Tous les tests d'inscription sont passés (${site})`);
process.exit(echecs ? 1 : 0);
