"use client";
// Modification des informations d'un document (pas de ses fichiers).
import { useActionState, useState } from "react";
import Link from "next/link";
import { modifierDocument, type EtatModification } from "@/app/mon-espace/actions";
import { completerAnnee, verifierAnnee } from "@/lib/annee";
import { ChoixChapitre } from "@/components/publier/ChoixChapitre";
import { TYPES_EPREUVE } from "@/lib/documents";
import type { CpgeAvecFilieres, Reference } from "@/components/publier/FormulairePublication";

const champ = "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";
const libelle = "flex flex-col gap-2 text-base font-semibold";

export type DocumentModifiable = {
  id: string; genre: "sujet" | "exercice"; titre: string; cpge_id: string; filiere_id: string; matiere_id: string;
  type_epreuve: string | null; chapitre: Reference | null; annee_scolaire: string; statut: string;
};

export function FormulaireModification({ doc, cpges, matieres }: { doc: DocumentModifiable; cpges: CpgeAvecFilieres[]; matieres: Reference[] }) {
  const [etat, envoyer, enCours] = useActionState<EtatModification, FormData>(modifierDocument, {});
  const [cpge, setCpge] = useState(doc.cpge_id);
  const [filiere, setFiliere] = useState(doc.filiere_id);
  const [matiere, setMatiere] = useState(doc.matiere_id);
  const [chapitre, setChapitre] = useState<Reference | null>(doc.chapitre);
  const [annee, setAnnee] = useState(doc.annee_scolaire);
  const filieres = cpges.find((c) => c.id === cpge)?.filieres ?? [];
  const erreurAnnee = verifierAnnee(annee);

  return (
    <form action={envoyer} className="flex flex-col gap-5 rounded-xl border border-bordure bg-white p-5">
      <input type="hidden" name="id" value={doc.id} />
      {doc.statut === "valide" && (
        <p className="rounded-lg bg-attente-pale px-3.5 py-3 text-[15px] text-attente">
          Ce document a été vérifié par un modérateur. Si vous le modifiez, il repassera en revue.
        </p>
      )}
      <label className={libelle}>
        Titre
        <input className={champ} name="titre" defaultValue={doc.titre} maxLength={160} required />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={libelle}>
          CPGE d&apos;origine
          <select className={champ} name="cpge" value={cpge} onChange={(e) => { setCpge(e.target.value); setFiliere(""); }}>
            {cpges.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
        <label className={libelle}>
          Filière
          <select className={champ} name="filiere" value={filiere} onChange={(e) => setFiliere(e.target.value)} required>
            <option value="">Choisissez</option>
            {filieres.map((f) => <option key={f.id} value={f.id}>{f.nom} ({f.niveau === 1 ? "1re année" : "2e année"})</option>)}
          </select>
        </label>
        <label className={libelle}>
          Matière
          <select className={champ} name="matiere" value={matiere} onChange={(e) => { setMatiere(e.target.value); setChapitre(null); }}>
            {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
          </select>
        </label>
        {doc.genre === "sujet" && (
          <label className={libelle}>
            Type d&apos;épreuve
            <select className={champ} name="type_epreuve" defaultValue={doc.type_epreuve ?? ""}>
              {Object.entries(TYPES_EPREUVE).map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
            </select>
          </label>
        )}
        <label className={libelle}>
          Année scolaire
          <input className={champ} name="annee" value={annee} inputMode="numeric" maxLength={9}
            onChange={(e) => setAnnee(completerAnnee(e.target.value))} aria-invalid={Boolean(erreurAnnee)} />
          {erreurAnnee && <span className="text-sm font-normal text-alerte">{erreurAnnee}</span>}
        </label>
      </div>
      {doc.genre === "exercice" && (
        <>
          <input type="hidden" name="chapitre" value={chapitre?.id ?? ""} />
          <ChoixChapitre key={matiere} matiere={matiere} valeur={chapitre} surChoix={setChapitre} />
        </>
      )}
      <p className="text-sm text-texte-doux">Le fichier ne peut pas être remplacé. Pour envoyer un autre fichier, supprimez ce document et publiez-en un nouveau.</p>
      {etat.erreur && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] text-alerte">{etat.erreur}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={enCours} className="h-[52px] rounded-lg bg-vert px-6 font-semibold text-white disabled:opacity-70">
          {enCours ? "Un instant…" : "Enregistrer"}
        </button>
        <Link href="/mon-espace" className="flex h-[52px] items-center px-4 font-medium">Annuler</Link>
      </div>
    </form>
  );
}
