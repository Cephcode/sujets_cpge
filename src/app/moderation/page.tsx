// Revue de la semaine : documents publiés pas encore vérifiés, à valider ou retirer.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleConnecte } from "@/lib/moderation";
import { BoutonAction } from "@/components/moderation/BoutonAction";
import { retirerDocument, validerDocument } from "./actions";
import { TYPES_EPREUVE, urlFichier } from "@/lib/documents";
import { MOTIFS } from "@/lib/signalements";

const debutSemaine = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // lundi
  return d;
};
const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Ouagadougou" });

async function Revue({ parametres }: { parametres: PageProps<"/moderation">["searchParams"] }) {
  const p = await parametres;
  const supabase = await createClient();
  if (!(await roleConnecte(supabase))) notFound();
  const cpgeFiltre = typeof p.cpge === "string" ? p.cpge : "";
  const genreFiltre = p.genre === "sujet" || p.genre === "exercice" ? p.genre : "";
  const lundi = debutSemaine();

  let requete = supabase.from("documents")
    .select("id, genre, titre, cpge_id, filiere_id, matiere_id, type_epreuve, chapitre_id, fichier_chemin, auteur_id, cree_le")
    .eq("statut", "publie").order("cree_le", { ascending: true }).limit(100);
  if (cpgeFiltre) requete = requete.eq("cpge_id", cpgeFiltre);
  if (genreFiltre) requete = requete.eq("genre", genreFiltre);
  const [{ data: docs }, semaine, verifies, { data: cpge }, { data: matieres }] = await Promise.all([
    requete,
    supabase.from("documents").select("*", { count: "exact", head: true }).gte("cree_le", lundi.toISOString()),
    supabase.from("documents").select("*", { count: "exact", head: true }).gte("cree_le", lundi.toISOString()).eq("statut", "valide"),
    supabase.from("cpge").select("id, nom_court, ordre").order("ordre"),
    supabase.from("matieres").select("id, nom"),
  ]);
  const liste = docs ?? [];
  const ids = liste.map((d) => d.id), auteurs = [...new Set(liste.map((d) => d.auteur_id))];
  const chap = [...new Set(liste.map((d) => d.chapitre_id).filter(Boolean))] as string[];
  const [{ data: profils }, { data: signalements }, { data: chapitres }] = await Promise.all([
    auteurs.length ? supabase.from("profils").select("id, nom, prenom").in("id", auteurs) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("signalements").select("document_id, motif").in("document_id", ids).eq("traite", false) : Promise.resolve({ data: [] }),
    chap.length ? supabase.from("chapitres").select("id, nom").in("id", chap) : Promise.resolve({ data: [] }),
  ]);
  const total = semaine.count ?? 0, faits = verifies.count ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-texte-doux">Semaine du {date(lundi)}</span>
          <h1 className="text-[28px] font-bold tracking-tight">Revue de la semaine</h1>
        </div>
        <div className="flex min-w-60 flex-col gap-2">
          <div className="flex justify-between text-[13px]"><span className="text-texte-moyen">Vérifiés cette semaine</span><span className="font-semibold">{faits} sur {total}</span></div>
          <div role="progressbar" aria-valuenow={faits} aria-valuemin={0} aria-valuemax={total} aria-label="Avancement de la revue" className="h-2 overflow-hidden rounded-full bg-bordure">
            <div className="h-full bg-vert" style={{ width: `${total ? Math.round((100 * faits) / total) : 0}%` }} />
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-bordure bg-white">
        <form className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 className="font-semibold">À vérifier ({liste.length})</h2>
          <div className="flex flex-wrap gap-2">
            <select name="cpge" defaultValue={cpgeFiltre} aria-label="Filtrer par CPGE" className="h-9 rounded-lg border border-bordure-champ bg-white px-2 text-[13px]">
              <option value="">Toutes les CPGE</option>
              {cpge?.map((c) => <option key={c.id} value={c.id}>{c.nom_court}</option>)}
            </select>
            <select name="genre" defaultValue={genreFiltre} aria-label="Filtrer par type" className="h-9 rounded-lg border border-bordure-champ bg-white px-2 text-[13px]">
              <option value="">Tous les types</option><option value="sujet">Sujets complets</option><option value="exercice">Exercices</option>
            </select>
            <button type="submit" className="h-9 rounded-lg bg-vert-pale px-3 text-[13px] font-semibold text-vert">Filtrer</button>
          </div>
        </form>
        {liste.length === 0 ? (
          <p className="border-t border-bordure p-6 text-center text-texte-doux">Rien à vérifier pour le moment.</p>
        ) : (
          <ul className="divide-y divide-bordure border-t border-bordure">
            {liste.map((d) => {
              const auteur = profils?.find((x) => x.id === d.auteur_id);
              const sig = (signalements ?? []).filter((s) => s.document_id === d.id);
              const detail = d.genre === "sujet" ? TYPES_EPREUVE[d.type_epreuve ?? ""] : chapitres?.find((c) => c.id === d.chapitre_id)?.nom;
              return (
                <li key={d.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${sig.length ? "bg-fond-avertissement" : ""}`}>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <a href={urlFichier(d.fichier_chemin)} target="_blank" rel="noopener" className="font-semibold">{d.titre}</a>
                    <span className="text-[12.5px] text-texte-doux">
                      {d.genre === "sujet" ? "Sujet complet" : "Exercice"} · {matieres?.find((m) => m.id === d.matiere_id)?.nom} · {detail}
                    </span>
                    <span className="text-[12.5px] text-texte-moyen">
                      <span className="mr-2 rounded bg-vert-pale px-1.5 py-0.5 text-vert">{cpge?.find((c) => c.id === d.cpge_id)?.nom_court}</span>
                      Publié par {auteur ? `${auteur.prenom} ${auteur.nom}` : "un compte supprimé"}
                      {sig.length > 0 && <strong className="ml-2 text-attente">{sig.length} signalement{sig.length > 1 ? "s" : ""} · {[...new Set(sig.map((s) => MOTIFS[s.motif]?.split(" ").slice(0, 3).join(" ")))].join(", ")}</strong>}
                    </span>
                  </div>
                  <div className="flex gap-2 sm:justify-end">
                    <BoutonAction action={retirerDocument.bind(null, d.id)} libelle="Retirer" style="danger"
                      confirmation={`Retirer « ${d.titre} » ? Le document et ses fichiers seront définitivement supprimés.`} />
                    <BoutonAction action={validerDocument.bind(null, d.id)} libelle="Valider" />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

export default function PageRevue({ searchParams }: PageProps<"/moderation">) {
  return <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}><Revue parametres={searchParams} /></Suspense>;
}
