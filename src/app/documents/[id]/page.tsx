// Fiche d'un document (maquette MobileSujet) : vignette, informations,
// téléchargement du sujet et du corrigé. Aucun PDF.js : la vignette suffit.
import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BoutonPartager } from "@/components/documents/BoutonPartager";
import {
  COLONNES_PUBLIQUES, TYPES_EPREUVE, nomTelechargement, poids, urlApercu, urlFichier, urlTelechargement,
  type DocumentPublic,
} from "@/lib/documents";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function chargerDocument(id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("documents").select(COLONNES_PUBLIQUES)
    .eq("id", id).in("statut", ["publie", "valide"]).maybeSingle();
  if (!data) return null;
  const doc = data as unknown as DocumentPublic;
  const [cpge, filiere, matiere, chapitre] = await Promise.all([
    supabase.from("cpge").select("nom, nom_court").eq("id", doc.cpge_id).single(),
    supabase.from("filieres").select("nom, niveau").eq("id", doc.filiere_id).single(),
    supabase.from("matieres").select("nom").eq("id", doc.matiere_id).single(),
    doc.chapitre_id ? supabase.from("chapitres").select("nom").eq("id", doc.chapitre_id).single() : Promise.resolve({ data: null }),
  ]);
  return { doc, cpge: cpge.data, filiere: filiere.data, matiere: matiere.data, chapitre: chapitre.data };
}

export async function generateMetadata({ params }: PageProps<"/documents/[id]">): Promise<Metadata> {
  const r = await chargerDocument((await params).id);
  return { title: r ? `${r.doc.titre} | Sujets CPGE` : "Document introuvable | Sujets CPGE" };
}

async function Fiche({ params }: { params: PageProps<"/documents/[id]">["params"] }) {
  const r = await chargerDocument((await params).id);
  if (!r) notFound();
  const { doc, cpge, filiere, matiere, chapitre } = r;
  const sousTitre = `${matiere?.nom ?? ""}, ${doc.genre === "sujet" ? `${(TYPES_EPREUVE[doc.type_epreuve ?? ""] ?? "sujet").toLowerCase()}` : `exercice${chapitre ? ` · ${chapitre.nom}` : ""}`}`;
  const ligne = "flex justify-between gap-3 border-b border-bordure py-3 text-base";

  return (
    <main className="flex flex-1 flex-col bg-white">
      <section className="relative bg-vert-fonce px-4 pt-1.5 pb-44 text-white">
        <div className="mx-auto max-w-xl">
          <div className="-mx-2.5 flex items-center justify-between">
            <Link href="/parcourir" aria-label="Retour" className="flex h-11 w-11 items-center justify-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
            </Link>
            <BoutonPartager titre={doc.titre} />
          </div>
          <p className="mt-2 mb-2 text-base font-medium text-texte-sur-fonce">{sousTitre}</p>
          <h1 className="text-[30px] leading-tight font-bold tracking-tight text-balance">{doc.titre}</h1>
        </div>
      </section>

      <div className="relative mx-auto -mt-36 flex w-full max-w-xl flex-col items-center gap-1 px-4">
        <a href={urlFichier(doc.fichier_chemin)} target="_blank" rel="noopener"
          className="block w-[236px] overflow-hidden border border-bordure-carte bg-white shadow-[0_10px_28px_rgba(11,59,42,0.18)]">
          {doc.apercu_chemin ? (
            <Image src={urlApercu(doc.apercu_chemin)} alt={`Première page : ${doc.titre}`} width={236} height={334}
              unoptimized className="block h-auto w-full" />
          ) : (
            <span className="flex h-[320px] items-center justify-center p-6 text-center text-sm text-texte-doux">Aperçu indisponible</span>
          )}
        </a>
        <a href={urlFichier(doc.fichier_chemin)} target="_blank" rel="noopener" className="flex min-h-12 items-center text-base font-semibold text-vert">
          {doc.fichier_pages ? `Voir les ${doc.fichier_pages} page${doc.fichier_pages > 1 ? "s" : ""}` : "Voir le document"}
        </a>
      </div>

      <div className="mx-auto w-full max-w-xl flex-1 px-4 pt-1 pb-3">
        <div className="flex items-center gap-3.5 border-y border-bordure py-3.5">
          <Image src={`/cpge/${doc.cpge_id}.webp`} alt="" width={58} height={30} unoptimized className="h-auto w-[58px]" />
          <span className="text-base leading-snug font-semibold">{cpge?.nom}</span>
        </div>
        <dl>
          <div className={ligne}><dt className="text-texte-doux">Filière</dt>
            <dd className="text-right font-semibold">{filiere ? `${filiere.nom} (${filiere.niveau === 1 ? "1re année" : "2e année"})` : ""}</dd></div>
          <div className={ligne}><dt className="text-texte-doux">Année scolaire</dt><dd className="text-right font-semibold">{doc.annee_scolaire}</dd></div>
          <div className={`${ligne} border-b-0`}><dt className="text-texte-doux">Fichier</dt>
            <dd className="text-right font-semibold">PDF, {poids(doc.fichier_taille)}{doc.corrige_taille ? ` · corrigé ${poids(doc.corrige_taille)}` : ""}</dd></div>
        </dl>
        <span className="inline-flex min-h-11 items-center text-[15px] font-medium text-alerte/60" title="Bientôt disponible">
          Signaler ce document (bientôt)
        </span>
      </div>

      <div className="sticky bottom-0 border-t border-bordure bg-white px-4 pt-3 pb-5">
        <div className="mx-auto flex max-w-xl gap-2.5">
          <a href={urlTelechargement(doc.fichier_chemin, nomTelechargement(doc.titre))}
            className="flex h-[54px] flex-1 items-center justify-center gap-2.5 rounded-lg bg-vert text-[17px] font-semibold text-white">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
            Télécharger
          </a>
          {doc.corrige_chemin && (
            <a href={urlTelechargement(doc.corrige_chemin, nomTelechargement(doc.titre, "-corrige"))}
              className="flex h-[54px] w-[118px] flex-none items-center justify-center rounded-lg bg-vert-pale text-[17px] font-semibold text-vert">
              Corrigé
            </a>
          )}
        </div>
      </div>
    </main>
  );
}

export default function PageDocument({ params }: PageProps<"/documents/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-texte-doux">Chargement…</p>}>
      <Fiche params={params} />
    </Suspense>
  );
}
