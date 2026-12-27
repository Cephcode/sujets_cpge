// Vérifie les tables de référence (étape 1) : contenu, lecture publique, écriture
// refusée, normalisation et suggestions de chapitres. Nettoie ce qu'il crée.
// Lancement : node --env-file=.env scripts/verifier-reference.mjs
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, opts);
const visiteur = createClient(url, pub, opts);

let echecs = 0;
const verifier = (ok, libelle, detail = "") => {
  if (!ok) echecs++;
  console.log(`${ok ? "OK   " : "ÉCHEC"}  ${libelle}${detail ? ` (${detail})` : ""}`);
};

const attendu = { cpge: 4, matieres: 7, filieres: 8, cpge_filieres: 14 };
const chapitresTest = [];
let compteId = null;

try {
  // 1. Contenu lisible par un visiteur.
  for (const [table, n] of Object.entries(attendu)) {
    const { data, error } = await visiteur.from(table).select("*");
    verifier(!error && data.length === n, `un visiteur lit ${table}`, error?.message ?? `${data.length} ligne(s), attendu ${n}`);
  }
  {
    const { data } = await visiteur.from("cpge_filieres").select("cpge_id, filiere_id").eq("cpge_id", "2ie");
    const f = data?.map((r) => r.filiere_id).sort().join(", ");
    verifier(f === "mp2i, mpi", "2iE propose MP2I et MPI", f);
  }
  {
    const { data } = await visiteur.from("filieres").select("id, niveau").order("ordre");
    const ok = data?.every((f) => f.niveau === (["mp", "pc", "mpi", "bcpst2"].includes(f.id) ? 2 : 1));
    verifier(ok, "chaque filière a la bonne année");
  }

  // 2. Écriture refusée pour un visiteur et pour un élève connecté.
  const email = `test-reference-${randomBytes(3).toString("hex")}@example.com`;
  const password = randomBytes(15).toString("base64url");
  const cree = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  compteId = cree.data.user.id;
  const eleve = createClient(url, pub, opts);
  await eleve.auth.signInWithPassword({ email, password });

  for (const [qui, client] of [["un visiteur", visiteur], ["un élève connecté", eleve]]) {
    const a = await client.from("matieres").insert({ id: "test", nom: "Test", ordre: 99 });
    verifier(Boolean(a.error), `${qui} ne peut pas ajouter de matière`, a.error?.code);
    const b = await client.from("cpge").update({ nom: "Piratée" }).eq("id", "epo").select();
    verifier(Boolean(b.error) || b.data.length === 0, `${qui} ne peut pas modifier une CPGE`, b.error?.code ?? "0 ligne modifiée");
    const c = await client.from("chapitres").insert({ matiere_id: "maths", nom: "Chapitre pirate" });
    verifier(Boolean(c.error), `${qui} ne peut pas encore créer de chapitre (ouvert à l'étape 2)`, c.error?.code);
  }

  // 3. Normalisation et unicité des chapitres (créés ici avec la clé secrète).
  const c1 = await admin.from("chapitres").insert({ matiere_id: "maths", nom: "  Séries   entières " }).select().single();
  if (c1.data) chapitresTest.push(c1.data.id);
  verifier(!c1.error && c1.data.nom === "Séries entières" && c1.data.nom_normalise === "series entieres",
    "nom nettoyé et normalisé", c1.error?.message ?? `« ${c1.data.nom} » → « ${c1.data.nom_normalise} »`);

  const c2 = await admin.from("chapitres").insert({ matiere_id: "maths", nom: "SERIES ENTIERES" }).select().single();
  if (c2.data) chapitresTest.push(c2.data.id);
  verifier(c2.error?.code === "23505", "doublon « SERIES ENTIERES » refusé", c2.error?.code ?? "accepté !");

  const c3 = await admin.from("chapitres").insert({ matiere_id: "physique", nom: "Séries entières" }).select().single();
  if (c3.data) chapitresTest.push(c3.data.id);
  verifier(!c3.error, "même nom accepté dans une autre matière", c3.error?.message);

  const c4 = await admin.from("chapitres").insert({ matiere_id: "maths", nom: "ab" }).select().single();
  if (c4.data) chapitresTest.push(c4.data.id);
  verifier(Boolean(c4.error), "nom de moins de 3 caractères refusé", c4.error?.code);

  // 4. Suggestions « Vouliez-vous dire ? » (appelées par un visiteur).
  for (const [saisie, doitTrouver] of [["serie entiere", true], ["séries", true], ["SERIES ENTIÈRES", true], ["Intégrales à paramètre", false]]) {
    const { data, error } = await visiteur.rpc("chapitres_proches", { p_matiere: "maths", p_nom: saisie });
    const trouve = data?.some((c) => c.nom === "Séries entières");
    verifier(!error && trouve === doitTrouver, `suggestion pour « ${saisie} »`, error?.message ?? (trouve ? `propose « Séries entières » (${data[0].similarite.toFixed(2)})` : "rien de proposé"));
  }
} catch (e) {
  verifier(false, "erreur inattendue", e.message);
} finally {
  if (chapitresTest.length) await admin.from("chapitres").delete().in("id", chapitresTest);
  if (compteId) await admin.auth.admin.deleteUser(compteId);
  const { count } = await admin.from("chapitres").select("*", { count: "exact", head: true });
  console.log(`\nNettoyage : ${chapitresTest.length} chapitre(s) et 1 compte de test supprimés, chapitres restants : ${count}`);
}
console.log(echecs ? `${echecs} test(s) en échec` : "Tous les tests des tables de référence sont passés");
process.exit(echecs ? 1 : 0);
