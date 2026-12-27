"use client";
// Choix du chapitre d'un exercice : la liste de la matière est chargée une fois,
// puis filtrée sur le téléphone à chaque lettre (sans accents ni majuscules).
// Si rien ne convient, l'élève crée le chapitre, après un « Vouliez-vous dire ? ».
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Chapitre = { id: string; nom: string };
const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const champ = "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";

export function ChoixChapitre({ matiere, valeur, surChoix }: {
  matiere: string;
  valeur: Chapitre | null;
  surChoix: (c: Chapitre | null) => void;
}) {
  const [liste, setListe] = useState<Chapitre[]>([]);
  const [saisie, setSaisie] = useState(valeur?.nom ?? "");
  const [proches, setProches] = useState<Chapitre[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    let annule = false;
    createClient().from("chapitres").select("id, nom").eq("matiere_id", matiere).order("nom")
      .then(({ data }) => { if (!annule) setListe(data ?? []); });
    return () => { annule = true; };
  }, [matiere]);

  const cherche = normaliser(saisie);
  const suggestions = useMemo(
    () => (cherche ? liste.filter((c) => normaliser(c.nom).includes(cherche)).slice(0, 8) : liste.slice(0, 8)),
    [liste, cherche],
  );
  const identique = liste.find((c) => normaliser(c.nom) === cherche);

  function choisir(c: Chapitre) {
    surChoix(c);
    setSaisie(c.nom);
    setProches(null);
    setMessage(null);
  }

  async function creer(confirme: boolean) {
    const nom = saisie.trim().replace(/\s+/g, " ");
    if (nom.length < 3 || nom.length > 80) return setMessage("Le nom du chapitre doit faire entre 3 et 80 caractères.");
    const supabase = createClient();
    setEnCours(true);
    try {
      if (!confirme) {
        const { data } = await supabase.rpc("chapitres_proches", { p_matiere: matiere, p_nom: nom });
        if (data?.length) return setProches(data.map((c: Chapitre) => ({ id: c.id, nom: c.nom })));
      }
      const { data, error } = await supabase.from("chapitres").insert({ matiere_id: matiere, nom }).select("id, nom").single();
      if (error) {
        setMessage(error.code === "23505" ? "Ce chapitre existe déjà : choisissez-le dans la liste." : "Création impossible. Réessayez.");
        return;
      }
      setListe((l) => [...l, data].sort((a, b) => a.nom.localeCompare(b.nom, "fr")));
      choisir(data);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-base font-semibold">
        Chapitre
        <input
          className={champ}
          value={saisie}
          onChange={(e) => { setSaisie(e.target.value); surChoix(null); setProches(null); setMessage(null); }}
          placeholder="Tapez le nom du chapitre"
          autoComplete="off"
          maxLength={80}
        />
      </label>
      {valeur ? (
        <p className="text-sm text-vert-moyen">Chapitre choisi : {valeur.nom}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {suggestions.map((c) => (
            <button key={c.id} type="button" onClick={() => choisir(c)}
              className="min-h-11 rounded-lg border border-bordure px-3 text-left text-[15px]">
              {c.nom}
            </button>
          ))}
          {cherche && !identique && !proches && (
            <button type="button" disabled={enCours} onClick={() => creer(false)}
              className="min-h-11 rounded-lg bg-vert-pale px-3 text-left text-[15px] font-semibold text-vert">
              Créer le chapitre « {saisie.trim()} »
            </button>
          )}
          {proches && (
            <div className="rounded-lg border border-jaune bg-fond-avertissement p-3 text-[15px]">
              <p className="font-semibold">Vouliez-vous dire :</p>
              <div className="mt-2 flex flex-col gap-1.5">
                {proches.map((c) => (
                  <button key={c.id} type="button" onClick={() => choisir(c)}
                    className="min-h-11 rounded-lg border border-bordure bg-white px-3 text-left">
                    {c.nom}
                  </button>
                ))}
                <button type="button" disabled={enCours} onClick={() => creer(true)}
                  className="min-h-11 rounded-lg px-3 text-left text-texte-doux underline">
                  Non, créer « {saisie.trim()} »
                </button>
              </div>
            </div>
          )}
          {!liste.length && !cherche && (
            <p className="text-sm text-texte-doux">Aucun chapitre pour cette matière : créez le premier.</p>
          )}
        </div>
      )}
      {message && <p role="alert" className="text-sm text-alerte">{message}</p>}
    </div>
  );
}
