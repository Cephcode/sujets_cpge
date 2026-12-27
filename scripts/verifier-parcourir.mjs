// Teste Parcourir et la fiche d'un document (étape 9), vus par un visiteur.
// Publie un petit jeu de documents de test (titres marqués d'une étiquette unique),
// dont un retiré, vérifie filtres, recherche, pastilles, fiche, téléchargement et
// poids du JavaScript, puis supprime tout.
// Prérequis : `npm run build && npx next start -p 3131`.
// Lancement : node --env-file=.env scripts/verifier-parcourir.mjs [http://localhost:3131]
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import sharp from "sharp";

const site = (process.argv[2] ?? "http://localhost:3131").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};
const TAG = `zz${randomBytes(3).toString("hex")}`;
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const comptes = [], fichiers = [], apercus = [];
let chapitreId = null;

async function eleve(nom, cpge, filiere) {
  const email = `test-parcourir-${nom}-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  comptes.push(data.user.id);
  const c = createClient(url, pub, opts);
  await c.auth.signInWithPassword({ email, password });
  const ine = "N" + Array.from({ length: 11 }, () => Math.floor(Math.random() * 10)).join("");
  await c.rpc("enregistrer_profil", { p_cpge: cpge, p_filiere: filiere, p_nom: "Test", p_prenom: nom, p_ine: ine, p_charte: true });
  return c;
}
async function publier(c, d, { corrige = false, apercu = false } = {}) {
  const f = `${randomUUID()}.pdf`;
  await c.storage.from("documents").upload(f, pdf, { contentType: "application/pdf" }); fichiers.push(f);
  let g = null, a = null;
  if (corrige) { g = `${randomUUID()}.pdf`; await c.storage.from("documents").upload(g, pdf, { contentType: "application/pdf" }); fichiers.push(g); }
  if (apercu) {
    a = `${randomUUID()}.webp`;
    const img = await sharp({ create: { width: 300, height: 424, channels: 3, background: "#ffffff" } }).webp().toBuffer();
    await c.storage.from("apercus").upload(a, img, { contentType: "image/webp" }); apercus.push(a);
  }
  const { data, error } = await c.from("documents").insert({
    fichier_chemin: f, fichier_taille: 1234567, fichier_pages: 6, corrige_chemin: g, corrige_taille: g ? 456789 : null,
    apercu_chemin: a, ...d,
  }).select("id").single();
  if (error) throw new Error(`publication « ${d.titre} » : ${error.message}`);
  return data.id;
}
// Le HTML de React contient des marqueurs « <!-- --> » entre les morceaux de texte : retirés.
const ouvrir = async (chemin) => { const r = await fetch(site + chemin, { redirect: "manual" }); return { status: r.status, html: (await r.text()).replace(/<!-- -->/g, "") }; };
// Page introuvable envoyée en flux continu : code 200 (comportement documenté de
// Next.js), mais écran « introuvable » et balise noindex.
const introuvable = (r) => r.html.includes("Page introuvable") && /<meta name="robots" content="noindex"/.test(r.html);
const nbAnnonce = (html) => Number(html.match(/(\d+) documents?</)?.[1] ?? -1);
const contient = (html, titre) => html.includes(titre.replace(/'/g, "&#x27;")) || html.includes(titre);

try {
  const A = await eleve("a", "epo", "mpsi"), B = await eleve("b", "insup", "mp");
  const ch = await A.from("chapitres").insert({ matiere_id: "maths", nom: `Séries entières ${TAG}` }).select("id").single();
  chapitreId = ch.data.id;
  const T = {
    d1: `Concours blanc : Séries entières ${TAG}`, d2: `DS d'optique ${TAG}`,
    d3: `Rayon de convergence ${TAG}`, d4: `Produit de Cauchy ${TAG}`, d5: `Sujet retiré ${TAG}`,
  };
  const base = { annee_scolaire: "2025-2026" };
  const id1 = await publier(A, { ...base, genre: "sujet", titre: T.d1, cpge_id: "epo", filiere_id: "mpsi", matiere_id: "maths", type_epreuve: "concours_blanc" }, { corrige: true, apercu: true });
  await publier(B, { annee_scolaire: "2024-2025", genre: "sujet", titre: T.d2, cpge_id: "2ie", filiere_id: "mp2i", matiere_id: "physique", type_epreuve: "ds" });
  await publier(B, { ...base, genre: "exercice", titre: T.d3, cpge_id: "insup", filiere_id: "mp", matiere_id: "maths", chapitre_id: chapitreId });
  await publier(A, { annee_scolaire: "2023-2024", genre: "exercice", titre: T.d4, cpge_id: "menapln", filiere_id: "mpsi", matiere_id: "maths", chapitre_id: chapitreId });
  const id5 = await publier(A, { annee_scolaire: "2022-2023", genre: "sujet", titre: T.d5, cpge_id: "epo", filiere_id: "pcsi", matiere_id: "maths", type_epreuve: "ds" });
  await admin.from("documents").update({ statut: "retire", motif_retrait: "Test" }).eq("id", id5);
  verifier(true, "5 documents de test publiés, dont 1 retiré");

  // --- Liste et filtres (visiteur)
  let r = await ouvrir(`/parcourir?q=${TAG}`);
  verifier(r.status === 200 && nbAnnonce(r.html) === 2 && contient(r.html, T.d1) && contient(r.html, T.d2) && !contient(r.html, T.d5),
    "Sujets complets : les 2 sujets en ligne, pas le sujet retiré", `${nbAnnonce(r.html)} annoncé(s)`);
  r = await ouvrir(`/parcourir?q=${TAG}&matiere=maths`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d1), "filtre Matière (maths)");
  r = await ouvrir(`/parcourir?q=${TAG}&cpge=epo&cpge=2ie`);
  verifier(nbAnnonce(r.html) === 2, "filtre CPGE (plusieurs cases)");
  r = await ouvrir(`/parcourir?q=${TAG}&cpge=2ie`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d2), "filtre CPGE (2iE seule)");
  r = await ouvrir(`/parcourir?q=${TAG}&annee=2024-2025`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d2), "filtre Année scolaire");
  r = await ouvrir(`/parcourir?q=${TAG}&corrige=1`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d1), "filtre « Avec corrigé uniquement »");
  r = await ouvrir(`/parcourir?q=${encodeURIComponent(`SÉRIES ENTIÈRES ${TAG.toUpperCase()}`)}`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d1), "recherche sans accents ni majuscules (« SÉRIES ENTIÈRES » trouve « Séries entières »)");
  r = await ouvrir(`/parcourir?q=${TAG}&genre=exercice&matiere=maths`);
  const pastille = r.html.match(new RegExp(`Séries entières ${TAG}<span[^>]*>(\\d+)</span>`))?.[1];
  verifier(nbAnnonce(r.html) === 2 && contient(r.html, T.d3) && contient(r.html, T.d4) && pastille === "2",
    "Exercices par chapitre : 2 exercices, pastille du chapitre avec « 2 »", `pastille : ${pastille}`);
  r = await ouvrir(`/parcourir?q=${TAG}&genre=exercice&matiere=maths&chapitre=${chapitreId}&niveau=2`);
  verifier(nbAnnonce(r.html) === 1 && contient(r.html, T.d3), "filtres Chapitre + Niveau (2e année : MP)");
  r = await ouvrir(`/parcourir`);
  const annees = [...r.html.matchAll(/<option value="(20\d\d-20\d\d)"/g)].map((m) => m[1]);
  verifier(annees.includes("2025-2026") && annees.includes("2024-2025") && annees.includes("2023-2024") && !annees.includes("2022-2023"),
    "le filtre Année ne propose que les années publiées (pas celle du seul document retiré)", annees.join(", "));
  r = await ouvrir(`/parcourir?q=${TAG}&page=999`);
  verifier(r.status === 200, "page de résultats hors limites : la page s'affiche sans erreur");

  // --- Fiche
  r = await ouvrir(`/documents/${id1}`);
  verifier(r.status === 200 && contient(r.html, T.d1) && r.html.includes("École polytechnique de Ouagadougou")
    && r.html.includes("Télécharger") && r.html.includes(">Corrigé<") && r.html.includes("/storage/v1/object/public/apercus/")
    && r.html.includes("Voir les 6 pages") && r.html.includes("1,2 Mo"),
    "fiche : titre, CPGE, vignette, « Voir les 6 pages », poids, Télécharger et Corrigé");
  const lienDl = r.html.match(/href="([^"]+\?download=[^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
  if (lienDl) {
    const dl = await fetch(lienDl);
    const debut = new TextDecoder().decode((await dl.arrayBuffer()).slice(0, 5));
    verifier(dl.ok && debut === "%PDF-" && /attachment/.test(dl.headers.get("content-disposition") ?? "")
      && /concours-blanc-series-entieres/.test(dl.headers.get("content-disposition") ?? ""),
      "Télécharger : vrai PDF, envoyé en pièce jointe avec un nom lisible", dl.headers.get("content-disposition") ?? "");
  } else verifier(false, "lien de téléchargement trouvé sur la fiche");
  r = await ouvrir(`/documents/${id5}`);
  verifier(introuvable(r) && !contient(r.html, T.d5), "la fiche d'un document retiré affiche « Page introuvable » (noindex)", `HTTP ${r.status}`);
  r = await ouvrir(`/documents/pas-un-identifiant`);
  verifier(introuvable(r), "une adresse de fiche invalide affiche « Page introuvable » (noindex)", `HTTP ${r.status}`);

  // --- Poids du JavaScript envoyé
  for (const [nom, chemin] of [["Parcourir", `/parcourir?q=${TAG}`], ["Fiche", `/documents/${id1}`]]) {
    const { html } = await ouvrir(chemin);
    const scripts = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]))];
    let brut = 0, gz = 0;
    for (const s of scripts) { const b = Buffer.from(await (await fetch(site + s)).arrayBuffer()); brut += b.length; gz += gzipSync(b).length; }
    const pdfjs = scripts.some((s) => /pdf/i.test(s));
    console.log(`       JavaScript ${nom} : ${scripts.length} fichiers, ${(brut / 1024).toFixed(0)} Ko (${(gz / 1024).toFixed(0)} Ko compressé)${pdfjs ? " — contient PDF.js !" : ""}, HTML ${(gzipSync(html).length / 1024).toFixed(0)} Ko compressé`);
    verifier(gz < 200 * 1024 && !pdfjs, `${nom} : JavaScript léger et sans PDF.js`);
  }
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  if (process.env.GARDER) { // pour des captures d'écran : nettoyage fait ensuite à la main
    console.log(`GARDER=1 : données gardées. Étiquette ${TAG} ; comptes ${comptes.join(",")} ; fichiers ${fichiers.join(",")} ; vignettes ${apercus.join(",")} ; chapitre ${chapitreId}`);
    process.exit(0);
  }
  for (const id of comptes) await admin.auth.admin.deleteUser(id);
  if (fichiers.length) await admin.storage.from("documents").remove(fichiers);
  if (apercus.length) await admin.storage.from("apercus").remove(apercus);
  if (chapitreId) await admin.from("chapitres").delete().eq("id", chapitreId);
  const t = await Promise.all([
    admin.from("documents").select("*", { count: "exact", head: true }),
    admin.storage.from("documents").list(""), admin.storage.from("apercus").list(""),
  ]);
  console.log(`\nNettoyage : ${comptes.length} compte(s) supprimé(s) ; restent documents ${t[0].count}, fichiers ${t[1].data?.length}, vignettes ${t[2].data?.length}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests de Parcourir et de la fiche sont passés");
process.exit(echecs ? 1 : 0);
