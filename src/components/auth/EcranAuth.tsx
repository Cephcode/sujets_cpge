// Écran commun à /connexion et /inscription : en-tête, Google, séparateur, formulaire.
import { EnteteAuth } from "@/components/auth/EnteteAuth";
import { BoutonGoogle } from "@/components/auth/BoutonGoogle";
import { FormulaireIdentifiants } from "@/components/auth/FormulaireIdentifiants";
import { cheminInterne } from "@/lib/navigation";
import { Attente, Chargement } from "@/components/site/Chargement";

type Parametres = Promise<Record<string, string | string[] | undefined>>;

async function Contenu({ mode, parametres }: { mode: "connexion" | "inscription"; parametres: Parametres }) {
  const p = await parametres;
  const suivant = cheminInterne(p.suivant);
  const erreurGoogle = p.erreur === "google";

  return (
    <>
      {erreurGoogle && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-3 text-[15px] leading-snug text-alerte">
          La connexion avec Google n&apos;a pas abouti. Réessayez, ou utilisez votre adresse e-mail.
        </p>
      )}
      <BoutonGoogle suivant={suivant} />
      <div className="flex items-center gap-3 text-sm text-texte-doux">
        <span className="h-px flex-1 bg-bordure" />
        ou avec une adresse e-mail
        <span className="h-px flex-1 bg-bordure" />
      </div>
      <FormulaireIdentifiants mode={mode} suivant={suivant} />
    </>
  );
}

export function EcranAuth({
  mode,
  parametres,
}: {
  mode: "connexion" | "inscription";
  parametres: Parametres;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <EnteteAuth
        titre={mode === "connexion" ? "Se connecter" : "Créer un compte"}
        sousTitre="Il sert uniquement à publier. Pour télécharger, vous n'en avez pas besoin."
      />
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 pt-6 pb-7">
        <Chargement attente={<Attente forme="formulaire" />}>
          <Contenu mode={mode} parametres={parametres} />
        </Chargement>
      </div>
    </main>
  );
}
