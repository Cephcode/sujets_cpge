// Parcourir (maquette Parcourir) : liste filtrée des documents en ligne.
// Tout se passe dans l'adresse (?matiere=…&cpge=…) : pas de JavaScript, un lien
// filtré peut se partager, la page reste légère sur un téléphone.
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EnteteSite } from "@/components/site/EnteteSite";
import { CarteDocument } from "@/components/documents/CarteDocument";
import { COLONNES_PUBLIQUES, normaliser, type DocumentPublic } from "@/lib/documents";

export const metadata: Metadata = { title: "Parcourir les sujets | Sujets CPGE" };

const PAR_PAGE = 20;
type Params = Record<string, string | string[] | undefined>;
const liste = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

// Adresse de la page avec certains paramètres changés.
function lien(p: Params, changements: Record<string, string | string[] | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...changements })) {
    if (k === "page" && !("page" in changements)) continue; // nouveau filtre → page 1
    for (const x of liste(v ?? undefined)) if (x) u.append(k, x);
  }
  const s = u.toString();
  return s ? `/parcourir?${s}` : "/parcourir";
}

async function Resultats({ parametres }: { parametres: Promise<Params> }) {
  const p = await parametres;
  const q = un(p.q).trim().slice(0, 100);
  const genre = un(p.genre) === "exercice" ? "exercice" : "sujet";
  const matiere = un(p.matiere);
  const chapitre = un(p.chapitre);
  const cpges = liste(p.cpge);
  const niveaux: string[] = liste(p.niveau).filter((n) => n === "1" || n === "2");
  const annee = un(p.annee);
  const avecCorrige = un(p.corrige) === "1";
  const tri = un(p.tri) === "annee" ? "annee" : "recent";
  const page = Math.max(1, Number(un(p.page)) || 1);

  const supabase = await createClient();
  const [{ data: cpge }, { data: filieres }, { data: matieres }, { data: annees }, chapitresRes] = await Promise.all([
    supabase.from("cpge").select("id, nom, nom_court, ordre").order("ordre"),
    supabase.from("filieres").select("id, nom, niveau, ordre").order("ordre"),
    supabase.from("matieres").select("id, nom, ordre").order("ordre"),
    supabase.rpc("annees_publiees"),
    genre === "exercice" && matiere ? supabase.rpc("chapitres_avec_compte", { p_matiere: matiere }) : Promise.resolve({ data: [] }),
  ]);
  const pastilles = (chapitresRes.data ?? []) as { id: string; nom: string; nb: number }[];

  // Documents en ligne seulement (un auteur voit aussi les siens retirés : on les exclut ici).
  let requete = supabase.from("documents").select(COLONNES_PUBLIQUES, { count: "exact" })
    .in("statut", ["publie", "valide"]).eq("genre", genre);
  if (matiere) requete = requete.eq("matiere_id", matiere);
  if (genre === "exercice" && chapitre) requete = requete.eq("chapitre_id", chapitre);
  if (cpges.length) requete = requete.in("cpge_id", cpges);
  if (niveaux.length === 1)
    requete = requete.in("filiere_id", (filieres ?? []).filter((f) => String(f.niveau) === niveaux[0]).map((f) => f.id));
  if (annee) requete = requete.eq("annee_scolaire", annee);
  if (avecCorrige) requete = requete.not("corrige_chemin", "is", null);
  if (q) requete = requete.ilike("titre_normalise", `%${normaliser(q).replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  requete = tri === "annee"
    ? requete.order("annee_scolaire", { ascending: false }).order("cree_le", { ascending: false })
    : requete.order("cree_le", { ascending: false });
  const { data, count, error } = await requete.range((page - 1) * PAR_PAGE, page * PAR_PAGE - 1);
  const docs = (data ?? []) as unknown as DocumentPublic[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));

  // Noms des chapitres des exercices affichés.
  const idsChapitres = [...new Set(docs.map((d) => d.chapitre_id).filter(Boolean))] as string[];
  const { data: nomsChapitres } = idsChapitres.length
    ? await supabase.from("chapitres").select("id, nom").in("id", idsChapitres)
    : { data: [] };

  const nomCpge = (id: string) => cpge?.find((c) => c.id === id)?.nom_court ?? id;
  const nomFiliere = (id: string) => {
    const f = filieres?.find((x) => x.id === id);
    return f ? `${f.nom}, ${f.niveau === 1 ? "1re année" : "2e année"}` : id;
  };
  const titreMatiere = matieres?.find((m) => m.id === matiere)?.nom ?? "Tous les sujets";
  const select = "h-10 w-full rounded-lg border border-bordure bg-white px-2.5 text-sm";
  const legende = "mb-2 text-[11px] tracking-wider text-texte-doux uppercase";

  const filtres = (
    <form action="/parcourir" className="flex flex-col gap-5">
      <input type="hidden" name="genre" value={genre} />
      {q && <input type="hidden" name="q" value={q} />}
      <fieldset className="flex flex-col gap-1">
        <legend className={legende}>CPGE d&apos;origine</legend>
        {cpge?.map((c) => (
          <label key={c.id} className="flex min-h-8 items-center gap-2.5 text-sm">
            <input type="checkbox" name="cpge" value={c.id} defaultChecked={cpges.includes(c.id)} className="h-[18px] w-[18px] accent-vert" />
            {c.nom_court === "INSUP" ? "INSUP La Salle" : c.nom_court}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-1">
        <legend className={legende}>Niveau</legend>
        {["1", "2"].map((n) => (
          <label key={n} className="flex min-h-8 items-center gap-2.5 text-sm">
            <input type="checkbox" name="niveau" value={n} defaultChecked={niveaux.includes(n)} className="h-[18px] w-[18px] accent-vert" />
            {n === "1" ? "1re année" : "2e année"}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className={legende.replace("mb-2 ", "")}>Matière</span>
        <select name="matiere" defaultValue={matiere} className={select}>
          <option value="">Toutes</option>
          {matieres?.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-2">
        <span className={legende.replace("mb-2 ", "")}>Année scolaire</span>
        <select name="annee" defaultValue={annee} className={select}>
          <option value="">Toutes</option>
          {(annees as string[] | null)?.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </label>
      <label className="flex min-h-8 items-center justify-between gap-2.5 border-t border-bordure pt-4 text-sm">
        Avec corrigé uniquement
        <input type="checkbox" name="corrige" value="1" defaultChecked={avecCorrige} className="h-[18px] w-[18px] accent-vert" />
      </label>
      <label className="flex flex-col gap-2">
        <span className={legende.replace("mb-2 ", "")}>Trier par</span>
        <select name="tri" defaultValue={tri} className={select}>
          <option value="recent">Plus récents</option>
          <option value="annee">Année scolaire</option>
        </select>
      </label>
      <button type="submit" className="h-11 rounded-lg bg-vert font-semibold text-white">Filtrer</button>
    </form>
  );

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      <aside className="rounded-xl border border-bordure bg-white p-5 lg:w-72 lg:flex-none">
        <details className="lg:hidden">
          <summary className="flex cursor-pointer items-center justify-between font-semibold">
            Filtres <Link href={lien({}, { genre })} className="inline-flex min-h-8 items-center text-[13px] font-normal text-vert">Réinitialiser</Link>
          </summary>
          <div className="pt-5">{filtres}</div>
        </details>
        <div className="hidden flex-col gap-5 lg:flex">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold">Filtres</span>
            <Link href={lien({}, { genre })} className="inline-flex min-h-8 items-center text-[13px] text-vert">Réinitialiser</Link>
          </div>
          {filtres}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] font-bold tracking-tight lg:text-[32px]">{titreMatiere}</h1>
          <span className="text-sm text-texte-doux">
            {q ? `Résultats pour « ${q} » · ` : ""}{total} document{total > 1 ? "s" : ""}
          </span>
        </div>

        <div role="tablist" className="flex gap-1 border-b border-bordure">
          {(["sujet", "exercice"] as const).map((g) => (
            <Link key={g} role="tab" aria-selected={genre === g} href={lien(p, { genre: g, chapitre: null })}
              className={`flex h-11 items-center border-b-2 px-3.5 text-sm ${genre === g ? "border-vert font-semibold text-vert" : "border-transparent font-medium text-texte-doux"}`}>
              {g === "sujet" ? "Sujets complets" : "Exercices par chapitre"}
            </Link>
          ))}
        </div>

        {genre === "exercice" && !matiere && (
          <p className="text-sm text-texte-doux">Choisissez une matière dans les filtres pour voir ses chapitres.</p>
        )}
        {pastilles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pastilles.map((c) => {
              const actif = c.id === chapitre;
              return (
                <Link key={c.id} href={lien(p, { chapitre: actif ? null : c.id })}
                  className={`flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] ${actif ? "bg-vert font-semibold text-white" : "border border-bordure bg-white font-medium"}`}>
                  {c.nom}<span className={actif ? "text-texte-sur-fonce" : "text-texte-doux"}>{c.nb}</span>
                </Link>
              );
            })}
          </div>
        )}

        {error && <p role="alert" className="text-alerte">Le chargement a échoué. Réessayez dans un instant.</p>}
        {!error && docs.length === 0 && (
          <div className="rounded-xl border border-bordure bg-white p-6 text-center">
            <p className="font-semibold">Aucun document ne correspond.</p>
            <p className="mt-1 text-sm text-texte-doux">Essayez d&apos;autres filtres, ou publiez le premier !</p>
          </div>
        )}
        <div className="grid gap-3.5 md:grid-cols-2">
          {docs.map((d) => (
            <CarteDocument key={d.id} doc={d} cpge={nomCpge(d.cpge_id)} filiere={nomFiliere(d.filiere_id)}
              chapitre={nomsChapitres?.find((c) => c.id === d.chapitre_id)?.nom} />
          ))}
        </div>

        {pages > 1 && (
          <nav aria-label="Pagination" className="flex justify-center gap-1.5 pt-2">
            {page > 1 && <Link href={lien(p, { page: String(page - 1) })} className="flex h-10 items-center rounded-lg border border-bordure px-3.5 text-sm">Précédent</Link>}
            <span className="flex h-10 items-center px-3 text-sm text-texte-doux">Page {page} sur {pages}</span>
            {page < pages && <Link href={lien(p, { page: String(page + 1) })} className="flex h-10 items-center rounded-lg border border-bordure px-3.5 text-sm">Suivant</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}

async function EnteteAvecRecherche({ parametres }: { parametres: Promise<Params> }) {
  return <EnteteSite recherche={un((await parametres).q)} />;
}

export default function Parcourir({ searchParams }: PageProps<"/parcourir">) {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <Suspense fallback={<EnteteSite />}><EnteteAvecRecherche parametres={searchParams} /></Suspense>
      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16">
        <nav aria-label="Fil d'Ariane" className="mb-5 flex gap-2 text-[13px] text-texte-doux">
          <Link href="/" className="inline-flex min-h-8 items-center">Accueil</Link><span className="flex items-center">/</span><span className="flex items-center text-texte">Parcourir</span>
        </nav>
        <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}>
          <Resultats parametres={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
