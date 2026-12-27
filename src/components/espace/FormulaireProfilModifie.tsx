"use client";
// Modifier son profil : CPGE, filière, nom, prénom. L'INE n'est pas modifiable.
import { useActionState, useState } from "react";
import Link from "next/link";
import { modifierProfil, type EtatProfilModifie } from "@/app/mon-espace/actions";
import type { CpgeAvecFilieres } from "@/components/publier/FormulairePublication";

const champ = "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";
const libelle = "flex flex-col gap-2 text-base font-semibold";

export function FormulaireProfilModifie({ profil, cpges, ineMasque }: {
  profil: { nom: string; prenom: string; cpge_id: string; filiere_id: string };
  cpges: CpgeAvecFilieres[];
  ineMasque: string;
}) {
  const [etat, envoyer, enCours] = useActionState<EtatProfilModifie, FormData>(modifierProfil, {});
  const [cpge, setCpge] = useState(profil.cpge_id);
  const [filiere, setFiliere] = useState(profil.filiere_id);
  const filieres = cpges.find((c) => c.id === cpge)?.filieres ?? [];

  return (
    <form action={envoyer} className="flex flex-col gap-5 rounded-xl border border-bordure bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={libelle}>Nom<input className={champ} name="nom" defaultValue={profil.nom} maxLength={80} required autoComplete="family-name" /></label>
        <label className={libelle}>Prénom<input className={champ} name="prenom" defaultValue={profil.prenom} maxLength={80} required autoComplete="given-name" /></label>
        <label className={libelle}>
          CPGE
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
      </div>
      <div className="flex flex-col gap-1 text-[15px]">
        <span className="font-semibold">INE</span>
        <span className="text-texte-doux">{ineMasque} · Il ne peut pas être modifié ici. En cas d&apos;erreur, contactez un administrateur.</span>
      </div>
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
