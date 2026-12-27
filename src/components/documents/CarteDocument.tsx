// Carte d'un document dans les listes (maquette Parcourir).
import Link from "next/link";
import { TYPES_EPREUVE, nomTelechargement, poids, urlTelechargement, type DocumentPublic } from "@/lib/documents";

export function CarteDocument({ doc, cpge, filiere, chapitre }: {
  doc: DocumentPublic;
  cpge: string;
  filiere: string;
  chapitre?: string;
}) {
  const detail = doc.genre === "exercice" ? chapitre ?? "Exercice" : TYPES_EPREUVE[doc.type_epreuve ?? ""] ?? "Sujet";
  return (
    <article className="flex flex-col gap-3.5 rounded-xl border border-bordure bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded bg-vert-pale px-2 py-0.5 text-[11.5px] text-vert">{cpge}</span>
        <span className="text-[11.5px] text-texte-doux">{doc.annee_scolaire}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <Link href={`/documents/${doc.id}`} className="py-1 text-base leading-snug font-semibold">{doc.titre}</Link>
        <span className="text-[13px] text-texte-doux">{detail} · {filiere}</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-bordure pt-3.5">
        <span className="text-[13px] text-texte-moyen">
          {doc.corrige_chemin ? "Corrigé inclus" : "Sans corrigé"} · {poids(doc.fichier_taille)}
        </span>
        <div className="flex gap-1.5">
          <Link href={`/documents/${doc.id}`} className="flex h-9 items-center rounded-lg px-3 text-[13px] font-semibold">Aperçu</Link>
          <a href={urlTelechargement(doc.fichier_chemin, nomTelechargement(doc.titre))} aria-label={`Télécharger ${doc.titre}`}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-bordure-champ px-3 text-[13px] font-semibold text-vert">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
            PDF
          </a>
        </div>
      </div>
    </article>
  );
}
