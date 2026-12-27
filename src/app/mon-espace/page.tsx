// Mon espace (maquette Espace) : profil, compteurs, liste de ses documents avec
// leur statut, modification et suppression.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lireEtatCompte } from "@/lib/compte";
import { EnteteSite } from "@/components/site/EnteteSite";
import { BoutonSupprimer } from "@/components/espace/BoutonSupprimer";
import { BoutonDeconnexion } from "@/components/auth/BoutonDeconnexion";
import { TYPES_EPREUVE } from "@/lib/documents";
import { Chargement } from "@/components/site/Chargement";

export const metadata: Metadata = { title: "Mon espace | Sujets CPGE" };

const STATUTS: Record<string, { libelle: string; classes: string }> = {
  valide: { libelle: "Vérifié", classes: "bg-vert-pale text-vert" },
  publie: { libelle: "En ligne", classes: "bg-info-pale text-info" },
  masque: { libelle: "En attente de revue", classes: "bg-attente-pale text-attente" },
  retire: { libelle: "Retiré", classes: "bg-alerte-pale text-alerte" },
};
const dateCourte = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Ouagadougou" });

async function Contenu({ parametres }: { parametres: PageProps<"/mon-espace">["searchParams"] }) {
  const p = await parametres;
  const supabase = await createClient();
  const etat = await lireEtatCompte(supabase);
  if (!etat.connecte) redirect("/connexion?suivant=%2Fmon-espace");
  if (!etat.profilComplet && !etat.role) redirect("/profil?suivant=%2Fmon-espace");

  const [{ data: profil }, { data: prive }, { data: docs }, { data: matieres }, { data: cpge }] = await Promise.all([
    supabase.from("profils").select("nom, prenom, cpge_id").eq("id", etat.userId!).maybeSingle(),
    supabase.from("profils_prives").select("ine").eq("id", etat.userId!).maybeSingle(),
    supabase.from("documents").select("id, genre, titre, matiere_id, type_epreuve, chapitre_id, statut, motif_retrait, cree_le")
      .eq("auteur_id", etat.userId!).order("cree_le", { ascending: false }),
    supabase.from("matieres").select("id, nom"),
    supabase.from("cpge").select("id, nom_court"),
  ]);
  const ids = [...new Set((docs ?? []).map((d) => d.chapitre_id).filter(Boolean))] as string[];
  const { data: chapitres } = ids.length ? await supabase.from("chapitres").select("id, nom").in("id", ids) : { data: [] };

  const liste = docs ?? [];
  const nom = profil ? `${profil.prenom} ${profil.nom}` : etat.email ?? "Mon compte";
  const initiales = profil ? `${profil.prenom[0] ?? ""}${profil.nom[0] ?? ""}`.toUpperCase() : (etat.email?.[0] ?? "?").toUpperCase();
  const typeDe = (d: (typeof liste)[number]) => d.genre === "sujet"
    ? `Sujet · ${TYPES_EPREUVE[d.type_epreuve ?? ""] ?? ""}`
    : `Exercice · ${chapitres?.find((c) => c.id === d.chapitre_id)?.nom ?? ""}`;
  const matiere = (id: string) => matieres?.find((m) => m.id === id)?.nom ?? id;
  const statut = (d: (typeof liste)[number]) => {
    const s = STATUTS[d.statut] ?? STATUTS.publie;
    return (
      <span className={`inline-block rounded-full px-2.5 py-1 text-[12.5px] font-medium ${s.classes}`}>
        {s.libelle}{d.statut === "retire" && d.motif_retrait ? ` · ${d.motif_retrait}` : ""}
      </span>
    );
  };
  const modifiable = (s: string) => s === "publie" || s === "valide";
  const lienModifier = (id: string, titre: string) => (
    <Link href={`/mon-espace/documents/${id}/modifier`} aria-label={`Modifier ${titre}`}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-bordure bg-white">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
    </Link>
  );

  return (
    <>
      {(p.modifie || p.profil) && (
        <p role="status" className="rounded-lg bg-vert-pale px-4 py-3 text-[15px] text-vert">
          {p.profil ? "Votre profil est à jour." : "Le document est modifié. S'il était vérifié, il repasse en revue."}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-5">
        {/* min-w-0 et wrap-anywhere : une adresse e-mail (comptes sans profil élève)
            n'a pas d'espace, elle doit pouvoir passer à la ligne n'importe où. */}
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className="flex h-16 w-16 flex-none items-center justify-center rounded-full bg-vert text-[22px] font-semibold text-white">{initiales}</span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className={`font-bold tracking-tight wrap-anywhere ${profil ? "text-[26px]" : "text-xl"}`}>{nom}</h1>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {profil && <span className="rounded bg-vert-pale px-2 py-0.5 text-vert">CPGE {cpge?.find((c) => c.id === profil.cpge_id)?.nom_court}</span>}
              {prive?.ine && <span className="rounded border border-bordure px-2 py-0.5 text-texte-moyen">INE ••••••{prive.ine.slice(-4)}</span>}
              <span className="rounded border border-bordure px-2 py-0.5 text-texte-moyen">
                {etat.role === "administrateur" ? "Administrateur" : etat.role === "moderateur" ? "Modérateur" : "Élève"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {profil && (
            <Link href="/mon-espace/profil" className="flex h-10 items-center rounded-lg border border-bordure-champ px-4 text-sm font-semibold text-vert">
              Modifier mon profil
            </Link>
          )}
          <BoutonDeconnexion />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[["Documents publiés", liste.length], ["Sujets complets", liste.filter((d) => d.genre === "sujet").length],
          ["Exercices", liste.filter((d) => d.genre === "exercice").length]].map(([libelle, n]) => (
          <div key={libelle} className="flex flex-col gap-1 rounded-xl border border-bordure bg-white p-4">
            <span className="text-[13px] leading-tight text-texte-doux">{libelle}</span>
            <span className="text-[32px] font-semibold tracking-tight">{n}</span>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-bordure bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-[17px] font-semibold">Mes documents</h2>
          <span className="text-[13px] text-texte-doux">Vous pouvez modifier les informations d&apos;un document ou le supprimer à tout moment.</span>
        </div>
        {liste.length === 0 ? (
          <div className="border-t border-bordure p-6 text-center">
            <p className="font-semibold">Vous n&apos;avez encore rien publié.</p>
            {etat.profilComplet && <Link href="/publier" className="mt-3 inline-flex rounded-lg bg-vert px-5 py-3 font-semibold text-white">Publier un document</Link>}
          </div>
        ) : (
          <>
            {/* Téléphone : cartes */}
            <ul className="divide-y divide-bordure border-t border-bordure md:hidden">
              {liste.map((d) => (
                <li key={d.id} className="flex flex-col gap-2 p-4">
                  {modifiable(d.statut)
                    ? <Link href={`/documents/${d.id}`} className="font-semibold leading-snug">{d.titre}</Link>
                    : <span className="font-semibold leading-snug">{d.titre}</span>}
                  <span className="text-[13px] text-texte-doux">{typeDe(d)} · {matiere(d.matiere_id)} · {dateCourte(d.cree_le)}</span>
                  <div className="flex items-center justify-between gap-2">
                    {statut(d)}
                    <div className="flex gap-1.5">{modifiable(d.statut) && lienModifier(d.id, d.titre)}<BoutonSupprimer id={d.id} titre={d.titre} /></div>
                  </div>
                </li>
              ))}
            </ul>
            {/* Ordinateur : tableau */}
            <div className="hidden overflow-x-auto border-t border-bordure md:block">
              <table className="w-full text-sm">
                <thead className="bg-fond-depot text-left text-[11px] tracking-wider text-texte-doux uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Document</th>
                    <th scope="col" className="px-4 py-3 font-medium">Type</th>
                    <th scope="col" className="px-4 py-3 font-medium">Matière</th>
                    <th scope="col" className="px-4 py-3 font-medium">Ajouté le</th>
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bordure">
                  {liste.map((d) => (
                    <tr key={d.id}>
                      <th scope="row" className="px-4 py-3.5 text-left font-medium">
                        {modifiable(d.statut) ? <Link href={`/documents/${d.id}`}>{d.titre}</Link> : d.titre}
                      </th>
                      <td className="px-4 py-3.5">{typeDe(d)}</td>
                      <td className="px-4 py-3.5">{matiere(d.matiere_id)}</td>
                      <td className="px-4 py-3.5 text-[12.5px]">{dateCourte(d.cree_le)}</td>
                      <td className="px-4 py-3.5">{statut(d)}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-end gap-1.5">{modifiable(d.statut) && lienModifier(d.id, d.titre)}<BoutonSupprimer id={d.id} titre={d.titre} /></div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}

export default function MonEspace({ searchParams }: PageProps<"/mon-espace">) {
  return (
    <div className="flex flex-1 flex-col bg-fond">
      <EnteteSite />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-8 pb-16">
        <Chargement>
          <Contenu parametres={searchParams} />
        </Chargement>
      </main>
    </div>
  );
}
