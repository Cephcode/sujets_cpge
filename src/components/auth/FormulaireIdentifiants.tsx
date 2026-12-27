"use client";
// Formulaire e-mail + mot de passe, en mode connexion ou inscription.
// Les erreurs renvoyées par l'action serveur s'affichent sous le formulaire.
import { useActionState } from "react";
import Link from "next/link";
import { connexionEmail, inscriptionEmail, type EtatFormulaire } from "@/app/(auth)/actions";

const champ =
  "h-[52px] w-full rounded-lg border border-bordure-champ bg-white px-3.5 text-base font-normal text-texte";

export function FormulaireIdentifiants({
  mode,
  suivant,
}: {
  mode: "connexion" | "inscription";
  suivant: string;
}) {
  const action = mode === "connexion" ? connexionEmail : inscriptionEmail;
  const [etat, envoyer, enCours] = useActionState<EtatFormulaire, FormData>(action, {});
  const autre = mode === "connexion" ? "/inscription" : "/connexion";
  const lienAutre = suivant === "/" ? autre : `${autre}?suivant=${encodeURIComponent(suivant)}`;

  return (
    <form action={envoyer} className="flex flex-col gap-5">
      <input type="hidden" name="suivant" value={suivant} />
      <label className="flex flex-col gap-2 text-base font-semibold">
        Adresse e-mail
        <input
          className={champ}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={etat.email}
        />
      </label>
      <label className="flex flex-col gap-2 text-base font-semibold">
        Mot de passe
        <input
          className={champ}
          type="password"
          name="mot_de_passe"
          autoComplete={mode === "connexion" ? "current-password" : "new-password"}
          minLength={mode === "inscription" ? 8 : undefined}
          required
        />
        {mode === "inscription" && (
          <span className="text-sm leading-snug font-normal text-texte-doux">
            8 caractères minimum. Notez-le bien : il ne pourra pas être réinitialisé par e-mail.
          </span>
        )}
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
        {enCours ? "Un instant…" : mode === "connexion" ? "Se connecter" : "Continuer"}
      </button>

      <div className="flex flex-col gap-2.5 border-t border-bordure pt-5">
        <p className="text-center text-base text-texte-doux">
          {mode === "connexion" ? "Pas encore de compte ?" : "Déjà inscrit ?"}
        </p>
        <Link href={lienAutre}
          className="flex h-[54px] items-center justify-center rounded-lg border-2 border-vert bg-white text-[17px] font-semibold text-vert hover:bg-vert-pale">
          {mode === "connexion" ? "Créer un compte" : "Se connecter"}
        </Link>
      </div>
      {mode === "connexion" && (
        <p className="text-center text-sm leading-snug text-texte-doux">
          Mot de passe oublié ? Le site n&apos;envoie pas d&apos;e-mail : demandez à un
          administrateur de le réinitialiser.
        </p>
      )}
    </form>
  );
}
