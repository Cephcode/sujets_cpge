// Bouton « Continuer avec Google » : simple formulaire envoyé à une action serveur,
// il fonctionne même avant le chargement du JavaScript (connexion lente).
import { connexionGoogle } from "@/app/(auth)/actions";

export function BoutonGoogle({ suivant }: { suivant: string }) {
  return (
    <form action={connexionGoogle}>
      <input type="hidden" name="suivant" value={suivant} />
      <button
        type="submit"
        className="flex h-[54px] w-full items-center justify-center rounded-lg border border-bordure-champ bg-white text-[17px] font-semibold text-texte"
      >
        Continuer avec Google
      </button>
    </form>
  );
}
