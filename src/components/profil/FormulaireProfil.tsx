"use client";
// Formulaire du profil élève (maquette MobileProfil) : CPGE en cartes avec logos,
// filière filtrée selon la CPGE, nom, prénom, INE contrôlé en direct, charte.
import { useActionState, useState } from "react";
import Image from "next/image";
import { enregistrerProfil, type EtatProfil } from "@/app/profil/actions";

export type OptionCpge = { id: string; nomCourt: string; filieres: { id: string; nom: string; niveau: number }[] };

const champ =
  "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";
const libelle = "flex flex-col gap-2 text-base font-semibold";
const aide = "text-sm leading-snug font-normal text-texte-doux";

export function FormulaireProfil({
  cpges,
  nomInitial,
  prenomInitial,
  depuisGoogle,
  suivant,
}: {
  cpges: OptionCpge[];
  nomInitial: string;
  prenomInitial: string;
  depuisGoogle: boolean;
  suivant: string;
}) {
  const [etat, envoyer, enCours] = useActionState<EtatProfil, FormData>(enregistrerProfil, {});
  const [cpge, setCpge] = useState(etat.valeurs?.cpge ?? "");
  const [filiere, setFiliere] = useState(etat.valeurs?.filiere ?? "");
  const [ine, setIne] = useState(etat.valeurs?.ine ?? "");

  // Sans CPGE choisie (ou sans JavaScript) : toutes les filières ; la base refuse de
  // toute façon une combinaison CPGE / filière qui n'existe pas.
  const toutes = [...new Map(cpges.flatMap((c) => c.filieres).map((f) => [f.id, f])).values()];
  const filieres = cpges.find((c) => c.id === cpge)?.filieres ?? toutes;
  const ineNettoye = ine.replace(/\s/g, "").toUpperCase();
  const ineValide = /^N[0-9]{11}$/.test(ineNettoye);

  return (
    <form action={envoyer} className="flex flex-col gap-5">
      <input type="hidden" name="suivant" value={suivant} />

      <fieldset>
        <legend className="mb-2.5 text-base font-semibold">Votre CPGE</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {cpges.map((c) => {
            const choisie = c.id === cpge;
            return (
              <label
                key={c.id}
                className={`relative flex h-[104px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] ${
                  choisie ? "border-2 border-vert bg-vert-pale" : "border border-bordure-carte bg-white"
                }`}
              >
                <input
                  type="radio"
                  name="cpge"
                  value={c.id}
                  checked={choisie}
                  onChange={() => {
                    setCpge(c.id);
                    setFiliere("");
                  }}
                  required
                  className="absolute top-2.5 right-2.5 h-[18px] w-[18px] accent-vert"
                />
                <span className="flex h-[46px] items-center">
                  <Image
                    src={`/cpge/${c.id}.webp`}
                    alt=""
                    width={88}
                    height={46}
                    unoptimized
                    className="max-h-[46px] w-auto max-w-[88px] object-contain mix-blend-multiply"
                  />
                </span>
                <span className="text-[15px] font-semibold">{c.nomCourt === "INSUP" ? "INSUP La Salle" : c.nomCourt}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className={libelle}>
        Filière
        <select
          name="filiere"
          className={champ}
          value={filiere}
          onChange={(e) => setFiliere(e.target.value)}
          required
        >
          <option value="">Choisissez votre filière</option>
          {filieres.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nom} ({f.niveau === 1 ? "1re année" : "2e année"})
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <label className={libelle}>
            Nom
            <input className={champ} type="text" name="nom" autoComplete="family-name" required
              maxLength={80} defaultValue={etat.valeurs?.nom ?? nomInitial} />
          </label>
          <label className={libelle}>
            Prénom
            <input className={champ} type="text" name="prenom" autoComplete="given-name" required
              maxLength={80} defaultValue={etat.valeurs?.prenom ?? prenomInitial} />
          </label>
        </div>
        {depuisGoogle && <span className={aide}>Repris de votre compte Google. Vous pouvez les corriger.</span>}
      </div>

      <label className={libelle}>
        INE
        <input
          className={champ}
          type="text"
          name="ine"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="N suivi de 11 chiffres"
          value={ine}
          onChange={(e) => setIne(e.target.value)}
          aria-invalid={ine !== "" && !ineValide}
          required
        />
        <span className={aide}>
          {ine !== "" && !ineValide ? (
            <span className="text-alerte">L&apos;INE commence par la lettre N, suivie de 11 chiffres.</span>
          ) : (
            "Il n'est jamais affiché publiquement."
          )}
        </span>
      </label>

      <label className="flex min-h-11 items-center gap-3 text-[15.5px] leading-snug">
        <input type="checkbox" name="charte" required className="h-5 w-5 flex-none accent-vert" />
        <span>
          J&apos;accepte la{" "}
          <a href="/charte" target="_blank" rel="noopener" className="font-semibold text-vert underline">
            charte d&apos;utilisation
          </a>
          .
        </span>
      </label>

      {etat.erreur && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] leading-snug text-alerte">
          {etat.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="h-[54px] rounded-lg bg-vert text-[17px] font-semibold text-white disabled:opacity-70"
      >
        {enCours ? "Un instant…" : "Terminer l'inscription"}
      </button>
    </form>
  );
}
