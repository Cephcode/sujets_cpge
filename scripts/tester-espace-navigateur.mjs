// Test de bout en bout de « Mon espace » dans Chrome : liste et statuts, INE
// masqué, modification d'un document (un document vérifié repasse en revue),
// modification du profil, suppression d'un document et de ses fichiers.
// Élève de test temporaire (INE fictif), tout est supprimé à la fin.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/tester-espace-navigateur.mjs [http://localhost:3131]
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { lancerChrome } from "./outils-chrome.mjs";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const email = `test-espace-${randomBytes(3).toString("hex")}@example.com`;
const motDePasse = randomBytes(12).toString("base64url");
const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
let userId = null, chrome = null;
const tous = [];

try {
  const cree = await admin.auth.admin.createUser({ email, password: motDePasse, email_confirm: true });
  userId = cree.data.user.id;
  const eleve = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, opts);
  await eleve.auth.signInWithPassword({ email, password: motDePasse });
  await eleve.rpc("enregistrer_profil", { p_cpge: "epo", p_filiere: "mpsi", p_nom: "Ouédraogo", p_prenom: "Aminata", p_ine: ine, p_charte: true });

  // Trois documents : un à vérifier, un vérifié, un retiré.
  const publier = async (titre, extra = {}) => {
    const f = `${randomUUID()}.pdf`, g = `${randomUUID()}.pdf`;
    await eleve.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" });
    await eleve.storage.from("documents").upload(g, pdf, { contentType: "application/pdf" });
    tous.push(f, g);
    const { data, error } = await eleve.from("documents").insert({ genre: "sujet", titre, cpge_id: "epo", filiere_id: "mpsi",
      matiere_id: "maths", type_epreuve: "ds", annee_scolaire: "2025-2026", fichier_chemin: f, fichier_taille: 2048,
      corrige_chemin: g, corrige_taille: 1024, ...extra }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: data.id, fichiers: [f, g] };
  };
  const d1 = await publier("DS n°1 à vérifier");
  const d2 = await publier("DS n°2 vérifié");
  const d3 = await publier("DS n°3 retiré");
  await admin.from("documents").update({ statut: "valide" }).eq("id", d2.id);
  await admin.from("documents").update({ statut: "retire", motif_retrait: "illisible" }).eq("id", d3.id);

  chrome = await lancerChrome(site);
  const { aller, attendreQue, remplir, cliquerTexte, texte, js } = chrome;
  // Attendre que React ait pris la main (hydratation) avant d'agir sur un champ contrôlé.
  const pret = async () => { await attendreQue(`document.readyState === "complete"`, 15000, "page prête"); await new Promise((r) => setTimeout(r, 1200)); };
  await aller("/connexion");
  await attendreQue(`!!document.querySelector('input[name="mot_de_passe"]')`, 15000, "connexion");
  await remplir('input[name="email"]', email);
  await remplir('input[name="mot_de_passe"]', motDePasse);
  await cliquerTexte("button", "Se connecter");
  await attendreQue(`location.pathname === "/"`, 20000, "accueil");

  // --- Liste et statuts
  await aller("/mon-espace");
  await attendreQue(`document.body.innerText.includes("Mes documents")`, 20000, "Mon espace");
  let t = await texte();
  const html = await js("document.documentElement.outerHTML");
  verifier(t.includes("Aminata Ouédraogo") && t.includes("CPGE EPO") && t.includes(`INE ••••••${ine.slice(-4)}`) && !html.includes(ine),
    "en-tête : nom, CPGE, INE masqué (jamais l'INE complet dans la page)");
  verifier(/Documents publiés\s*3/.test(t) && /Sujets complets\s*3/.test(t) && /Exercices\s*0/.test(t), "compteurs : 3 documents, 3 sujets, 0 exercice");
  verifier(t.includes("En ligne") && t.includes("Vérifié") && t.includes("Retiré · illisible"), "statuts : En ligne, Vérifié, Retiré avec le motif");
  const nbModifier = await js(`document.querySelectorAll('a[aria-label^="Modifier"]').length`);
  verifier(nbModifier === 4, "le document retiré n'a pas de bouton Modifier", `${nbModifier} liens (2 par document modifiable : carte + tableau)`);

  // --- Modifier un document vérifié : il repasse en revue
  await aller(`/mon-espace/documents/${d2.id}/modifier`);
  await attendreQue(`!!document.querySelector('input[name="titre"]')`, 15000, "formulaire de modification");
  await pret();
  verifier((await texte()).includes("repassera en revue"), "avertissement : un document vérifié repassera en revue");
  await remplir('input[name="titre"]', "DS n°2 : électrostatique");
  await remplir('select[name="matiere"]', "physique");
  await remplir('input[name="annee"]', "2024");
  await cliquerTexte("button", "Enregistrer");
  await attendreQue(`location.pathname === "/mon-espace"`, 20000, "retour à Mon espace");
  let { data: m } = await admin.from("documents").select("titre, matiere_id, annee_scolaire, statut, fichier_chemin").eq("id", d2.id).single();
  verifier(m.titre === "DS n°2 : électrostatique" && m.matiere_id === "physique" && m.annee_scolaire === "2024-2025" && m.statut === "publie" && m.fichier_chemin === d2.fichiers[0],
    "document modifié (titre, matière, année complétée), repassé « En ligne », fichier inchangé");

  // --- Un document retiré ne se modifie pas
  await aller(`/mon-espace/documents/${d3.id}/modifier`);
  await attendreQue(`document.body.innerText.includes("Page introuvable")`, 15000, "page introuvable");
  verifier(true, "la page de modification d'un document retiré est introuvable");

  // --- Modifier le profil (passage en 2e année)
  await aller("/mon-espace/profil");
  await attendreQue(`!!document.querySelector('select[name="filiere"]')`, 15000, "formulaire de profil");
  await pret();
  t = await texte();
  verifier(t.includes(`••••••${ine.slice(-4)}`) && !(await js("document.documentElement.outerHTML")).includes(ine), "profil : INE masqué et non modifiable");
  await remplir('select[name="filiere"]', "mp");
  await cliquerTexte("button", "Enregistrer");
  await attendreQue(`location.pathname === "/mon-espace" && document.body.innerText.includes("Votre profil est à jour")`, 20000, "retour à Mon espace");
  const { data: p } = await admin.from("profils").select("filiere_id").eq("id", userId).single();
  verifier(p.filiere_id === "mp" && (await texte()).includes("Votre profil est à jour"), "profil modifié (MPSI → MP) avec message de confirmation");

  // --- Supprimer un document : la ligne et les fichiers disparaissent
  await attendreQue(`document.body.innerText.includes("DS n°1 à vérifier")`, 15000, "liste chargée");
  await pret();
  await cliquerTexte("button", "Supprimer DS n°1 à vérifier");
  await attendreQue(`!document.body.innerText.includes("DS n°1 à vérifier")`, 20000, "disparition du document");
  const { data: reste } = await admin.from("documents").select("id").eq("id", d1.id);
  const r = await fetch(`${url}/storage/v1/object/public/documents/${d1.fichiers[0]}?v=${Date.now()}`);
  const { data: listeStockage } = await admin.storage.from("documents").list("", { search: d1.fichiers[0] });
  verifier(reste.length === 0 && listeStockage.length === 0, "document supprimé, et ses fichiers retirés du stockage",
    `lien public juste après : HTTP ${r.status}${r.ok ? " (encore servi par le cache, jusqu'à 1 h)" : ""}`);
  verifier(/Documents publiés\s*2/.test(await texte()), "le compteur passe à 2");
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
  try { console.log("       page :", await chrome?.js("location.href")); for (const l of chrome?.consoleChrome.slice(-8) ?? []) console.log("       console →", l); } catch {}
} finally {
  await chrome?.fermer();
  if (userId) {
    await admin.auth.admin.deleteUser(userId);
    await admin.storage.from("documents").remove(tous);
    const t = await Promise.all([admin.from("documents").select("*", { count: "exact", head: true }), admin.storage.from("documents").list("")]);
    console.log(`\nNettoyage : compte supprimé ; restent documents ${t[0].count}, fichiers ${t[1].data?.length}`);
  }
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests de Mon espace sont passés");
process.exit(echecs ? 1 : 0);
