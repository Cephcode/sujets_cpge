"use client";
// Formulaire de publication (maquette Publier, adaptée au téléphone).
// Les fichiers, déjà compressés, partent directement du navigateur vers Supabase
// Storage ; l'action serveur vérifie qu'il s'agit de PDF puis enregistre le document.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { completerAnnee, verifierAnnee } from "@/lib/annee";
import { enregistrerDocument } from "@/app/publier/actions";
import { ChampFichier } from "@/components/publier/ChampFichier";
import { ChoixChapitre } from "@/components/publier/ChoixChapitre";
import type { Resultat } from "@/lib/compression";

export type Reference = { id: string; nom: string };
export type CpgeAvecFilieres = Reference & { filieres: (Reference & { niveau: number })[] };

const champ = "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";
const libelle = "flex flex-col gap-2 text-base font-semibold";
const TYPES: Reference[] = [
  { id: "concours_blanc", nom: "Concours blanc" },
  { id: "ds", nom: "Devoir surveillé (DS)" },
  { id: "dm", nom: "Devoir maison (DM)" },
  { id: "interrogation", nom: "Interrogation" },
];

export function FormulairePublication({ cpges, matieres, cpgeProfil, filiereProfil }: {
  cpges: CpgeAvecFilieres[];
  matieres: Reference[];
  cpgeProfil: string;
  filiereProfil: string;
}) {
  const router = useRouter();
  const [genre, setGenre] = useState<"sujet" | "exercice">("sujet");
  const [titre, setTitre] = useState("");
  const [cpge, setCpge] = useState(cpgeProfil);
  const [filiere, setFiliere] = useState(filiereProfil);
  const [matiere, setMatiere] = useState("");
  const [typeEpreuve, setTypeEpreuve] = useState("");
  const [chapitre, setChapitre] = useState<Reference | null>(null);
  const [annee, setAnnee] = useState("");
  const [sujet, setSujet] = useState<Resultat | null>(null);
  const [corrige, setCorrige] = useState<Resultat | null>(null);
  const [charte, setCharte] = useState(false);
  const [etat, setEtat] = useState<{ enCours?: string; erreur?: string }>({});

  const filieres = cpges.find((c) => c.id === cpge)?.filieres ?? [];
  const erreurAnnee = annee ? verifierAnnee(annee) : null;

  function verifier(): string | null {
    if (titre.trim().length < 3) return "Donnez un titre (3 caractères au moins).";
    if (!filiere) return "Choisissez la filière.";
    if (!matiere) return "Choisissez la matière.";
    if (genre === "sujet" && !typeEpreuve) return "Choisissez le type d'épreuve.";
    if (genre === "exercice" && !chapitre) return "Choisissez ou créez le chapitre.";
    if (verifierAnnee(annee)) return verifierAnnee(annee);
    if (!sujet) return genre === "sujet" ? "Ajoutez le sujet." : "Ajoutez l'exercice.";
    if (!charte) return "Cochez la case de la charte d'utilisation.";
    return null;
  }

  async function publier(e: React.FormEvent) {
    e.preventDefault();
    const probleme = verifier();
    if (probleme) return setEtat({ erreur: probleme });
    const supabase = createClient();
    const envoyes: string[] = [];
    let apercuEnvoye: string | undefined;
    const envoyer = async (r: Resultat) => {
      const chemin = `${crypto.randomUUID()}.pdf`; // nom aléatoire : jamais de nom ni d'INE
      const { error } = await supabase.storage.from("documents")
        .upload(chemin, r.fichier, { contentType: "application/pdf", cacheControl: "3600", upsert: false });
      if (error) throw new Error("L'envoi du fichier a échoué. Vérifiez votre connexion et réessayez.");
      envoyes.push(chemin);
      return chemin;
    };
    try {
      setEtat({ enCours: "Envoi du fichier…" });
      const cheminSujet = await envoyer(sujet!);
      const cheminCorrige = corrige ? (setEtat({ enCours: "Envoi du corrigé…" }), await envoyer(corrige)) : undefined;
      if (sujet!.apercu) {
        // Vignette de la 1re page : facultative, une erreur ici ne bloque pas la publication.
        const chemin = `${crypto.randomUUID()}.webp`;
        const { error } = await supabase.storage.from("apercus")
          .upload(chemin, sujet!.apercu, { contentType: "image/webp", cacheControl: "3600", upsert: false });
        if (!error) apercuEnvoye = chemin;
      }
      setEtat({ enCours: "Enregistrement…" });
      const r = await enregistrerDocument({
        genre, titre, cpge, filiere, matiere, annee, charte,
        typeEpreuve: genre === "sujet" ? typeEpreuve : undefined,
        chapitre: genre === "exercice" ? chapitre!.id : undefined,
        fichier: { chemin: cheminSujet, taille: sujet!.poidsApres, pages: sujet!.pages },
        corrige: cheminCorrige ? { chemin: cheminCorrige, taille: corrige!.poidsApres } : undefined,
        apercu: apercuEnvoye,
      });
      if (r.erreur) throw new Error(r.erreur);
      router.push(`/publier/merci?titre=${encodeURIComponent(titre.trim())}`);
    } catch (err) {
      // Les fichiers envoyés pour une publication ratée sont supprimés.
      if (envoyes.length) await supabase.storage.from("documents").remove(envoyes);
      if (apercuEnvoye) await supabase.storage.from("apercus").remove([apercuEnvoye]);
      setEtat({ erreur: err instanceof Error ? err.message : "La publication a échoué. Réessayez." });
    }
  }

  const carte = (actif: boolean) =>
    `flex items-start gap-3.5 rounded-[10px] p-4 text-left ${actif ? "border-[1.5px] border-vert bg-vert-pale" : "border-[1.5px] border-bordure-carte bg-white"}`;

  return (
    <form onSubmit={publier} className="flex flex-col gap-5" noValidate>
      <section className="flex flex-col gap-3 rounded-xl border border-bordure bg-white p-5">
        <h2 className="text-base font-semibold"><span className="mr-2 text-xs text-vert">1</span>Que partagez-vous ?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["sujet", "exercice"] as const).map((g) => (
            <button key={g} type="button" aria-pressed={genre === g} onClick={() => setGenre(g)} className={carte(genre === g)}>
              <span className={`mt-0.5 h-5 w-5 flex-none rounded-full ${genre === g ? "border-[6px] border-vert" : "border-[1.5px] border-bordure-champ"}`} />
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold">{g === "sujet" ? "Un sujet complet" : "Un exercice seul"}</span>
                <span className="text-[13px] leading-snug text-texte-doux">
                  {g === "sujet" ? "DS, DM, concours blanc, interrogation : rangé par matière." : "Un exercice rattaché à un chapitre précis."}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-bordure bg-white p-5">
        <h2 className="text-base font-semibold"><span className="mr-2 text-xs text-vert">2</span>Informations</h2>
        <label className={libelle}>
          Titre
          <input className={champ} value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={160}
            placeholder={genre === "sujet" ? "Ex. : Concours blanc n°2 : analyse et algèbre" : "Ex. : Rayon de convergence"} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={libelle}>
            CPGE d&apos;origine
            <select className={champ} value={cpge} onChange={(e) => { setCpge(e.target.value); setFiliere(""); }}>
              {cpges.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </label>
          <label className={libelle}>
            Filière
            <select className={champ} value={filiere} onChange={(e) => setFiliere(e.target.value)}>
              <option value="">Choisissez</option>
              {filieres.map((f) => <option key={f.id} value={f.id}>{f.nom} ({f.niveau === 1 ? "1re année" : "2e année"})</option>)}
            </select>
          </label>
          <label className={libelle}>
            Matière
            <select className={champ} value={matiere} onChange={(e) => { setMatiere(e.target.value); setChapitre(null); }}>
              <option value="">Choisissez</option>
              {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </label>
          {genre === "sujet" && (
            <label className={libelle}>
              Type d&apos;épreuve
              <select className={champ} value={typeEpreuve} onChange={(e) => setTypeEpreuve(e.target.value)}>
                <option value="">Choisissez</option>
                {TYPES.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
              </select>
            </label>
          )}
          <label className={libelle}>
            Année scolaire
            <input className={champ} value={annee} inputMode="numeric" placeholder="Ex. : 2025-2026" maxLength={9}
              onChange={(e) => setAnnee(completerAnnee(e.target.value))} aria-invalid={Boolean(erreurAnnee)} />
            {erreurAnnee && <span className="text-sm font-normal text-alerte">{erreurAnnee}</span>}
          </label>
        </div>
        {genre === "exercice" && (matiere
          ? <ChoixChapitre key={matiere} matiere={matiere} valeur={chapitre} surChoix={setChapitre} />
          : <p className="text-sm text-texte-doux">Choisissez d&apos;abord la matière pour indiquer le chapitre.</p>)}
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-bordure bg-white p-5">
        <h2 className="text-base font-semibold"><span className="mr-2 text-xs text-vert">3</span>Fichiers</h2>
        <ChampFichier libelle={genre === "sujet" ? "Le sujet" : "L'exercice"}
          aide="Un PDF, ou plusieurs photos (une par page) · compressé sur votre téléphone avant l'envoi"
          surResultat={setSujet} />
        <ChampFichier libelle="Le corrigé (facultatif)" aide="Un PDF ou des photos" surResultat={setCorrige} />
      </section>

      <label className="flex items-start gap-3 text-[15px] leading-snug">
        <input type="checkbox" checked={charte} onChange={(e) => setCharte(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-vert" />
        <span>
          Je certifie que ce document respecte la{" "}
          <a href="/charte" target="_blank" rel="noopener" className="font-semibold text-vert underline">charte d&apos;utilisation</a>{" "}
          et qu&apos;il ne contient aucune information personnelle d&apos;autres élèves.
        </span>
      </label>

      {etat.erreur && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] leading-snug text-alerte">{etat.erreur}</p>}

      <button type="submit" disabled={Boolean(etat.enCours)}
        className="h-[54px] rounded-lg bg-vert text-[17px] font-semibold text-white disabled:opacity-70">
        {etat.enCours ?? "Publier"}
      </button>
    </form>
  );
}
