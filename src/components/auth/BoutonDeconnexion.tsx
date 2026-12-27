// Bouton « Se déconnecter » (formulaire envoyé à une action serveur, sans JavaScript).
import { deconnexion } from "@/app/(auth)/actions";

export function BoutonDeconnexion({ variante = "clair" }: { variante?: "clair" | "sur-fonce" }) {
  return (
    <form action={deconnexion}>
      <button type="submit"
        className={variante === "sur-fonce"
          ? "flex h-10 w-full items-center px-3 text-sm font-medium text-texte-sur-fonce underline"
          : "flex h-10 items-center rounded-lg border border-bordure-champ px-4 text-sm font-semibold text-texte-moyen"}>
        Se déconnecter
      </button>
    </form>
  );
}
