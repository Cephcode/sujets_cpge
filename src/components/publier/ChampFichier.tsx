"use client";
// Choix d'un fichier (un PDF ou plusieurs photos), compression dans le navigateur,
// puis aperçu de la 1re page, poids avant / après et lien vers le PDF compressé.
import { useEffect, useState } from "react";
import type { Progression, Resultat } from "@/lib/compression";

export const SEUIL_AVERTISSEMENT = 5 * 1024 * 1024;
export const LIMITE = 50 * 1024 * 1024;

export const poids = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;

const MODES: Record<Resultat["mode"], string> = {
  texte: "PDF avec du texte : le texte est conservé tel quel",
  scan: "PDF scanné : pages nettoyées et compressées",
  photos: "Photos rassemblées en un PDF",
};

export function ChampFichier({ libelle, aide, surResultat }: {
  libelle: string;
  aide: string;
  surResultat: (r: Resultat | null) => void;
}) {
  const [progression, setProgression] = useState<Progression | null>(null);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [liens, setLiens] = useState<{ apercu?: string; pdf?: string }>({});

  // Libère les adresses temporaires des fichiers quand elles ne servent plus.
  useEffect(() => () => { if (liens.apercu) URL.revokeObjectURL(liens.apercu); if (liens.pdf) URL.revokeObjectURL(liens.pdf); }, [liens]);

  async function choisir(fichiers: File[]) {
    if (!fichiers.length) return;
    setErreur(null);
    setResultat(null);
    surResultat(null);
    setProgression({ etape: "Préparation", fait: 0, total: 1 });
    try {
      // Le module de compression (et PDF.js) n'est téléchargé qu'ici.
      const { compresser } = await import("@/lib/compression");
      const r = await compresser(fichiers, setProgression);
      if (r.poidsApres > LIMITE) {
        setErreur(`Même compressé, le fichier pèse ${poids(r.poidsApres)} : la limite est de 50 Mo. Découpez-le (par exemple un fichier par devoir).`);
        return;
      }
      setResultat(r);
      setLiens({ apercu: r.apercu ? URL.createObjectURL(r.apercu) : undefined, pdf: URL.createObjectURL(r.fichier) });
      surResultat(r);
    } catch (e) {
      setErreur(e instanceof Error && e.name === "ErreurCompression" ? e.message
        : e instanceof Error && e.message ? e.message : "La compression a échoué. Essayez avec un autre fichier.");
    } finally {
      setProgression(null);
    }
  }

  function retirer() {
    setResultat(null);
    setLiens({});
    surResultat(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-base font-semibold">{libelle}</span>
      {!resultat && !progression && (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-bordure-champ bg-fond-depot p-6 text-center">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-vert">
            <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
          </svg>
          <span className="text-[15px] font-semibold">Choisir un PDF ou des photos</span>
          <span className="text-[13px] text-texte-doux">{aide}</span>
          <input type="file" className="sr-only" multiple
            accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              // Copie immédiate : vider le champ (pour pouvoir rechoisir le même
              // fichier) vide aussi sa liste de fichiers.
              const fichiers = Array.from(e.target.files ?? []);
              e.target.value = "";
              choisir(fichiers);
            }} />
        </label>
      )}

      {progression && (
        <div className="rounded-[10px] border border-bordure p-4" aria-live="polite">
          <p className="text-[15px]">{progression.etape}{progression.total > 1 ? ` : ${progression.fait} sur ${progression.total}` : "…"}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-bordure">
            <div className="h-full bg-vert" style={{ width: `${Math.round((100 * progression.fait) / Math.max(1, progression.total))}%` }} />
          </div>
          <p className="mt-2 text-[13px] text-texte-doux">Vous pouvez continuer à remplir le formulaire pendant ce temps.</p>
        </div>
      )}

      {resultat && (
        <div className="flex gap-3.5 rounded-[10px] border border-bordure p-3.5">
          {liens.apercu && (
            // eslint-disable-next-line @next/next/no-img-element -- adresse locale temporaire (blob:)
            <img src={liens.apercu} alt="Aperçu de la première page" className="h-28 w-20 flex-none rounded border border-bordure object-cover object-top" />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-[14px]">
            <span className="font-semibold">
              {resultat.pages} page{resultat.pages > 1 ? "s" : ""} · {poids(resultat.poidsApres)}
            </span>
            <span className="text-texte-doux">
              {resultat.original ? `Déjà optimisé : envoyé tel quel (${poids(resultat.poidsAvant)})`
                : `Avant : ${poids(resultat.poidsAvant)}, soit ${Math.round(100 - (100 * resultat.poidsApres) / resultat.poidsAvant)} % de gagné`}
            </span>
            <span className="text-texte-doux">{MODES[resultat.mode]}</span>
            {resultat.poidsApres > SEUIL_AVERTISSEMENT && (
              <span className="text-alerte">Fichier lourd pour les élèves au forfait limité. Si possible, découpez-le par devoir.</span>
            )}
            <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {liens.pdf && <a href={liens.pdf} target="_blank" rel="noopener" className="font-semibold text-vert underline">Vérifier le PDF</a>}
              <button type="button" onClick={retirer} className="text-alerte underline">Retirer</button>
            </span>
          </div>
        </div>
      )}
      {erreur && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] leading-snug text-alerte">{erreur}</p>}
    </div>
  );
}
