// Attente d'une partie de page qui dépend de la base : des lignes grises à la
// place du texte « Chargement… », puis le contenu glisse doucement à sa place.
import { Suspense, ViewTransition } from "react";

export function Attente({ lignes = 3, forme = "liste", className = "" }: { lignes?: number; forme?: "liste" | "formulaire"; className?: string }) {
  if (forme === "formulaire")
    return (
      <div role="status" aria-label="Chargement" className={`flex max-w-xl flex-col gap-5 py-2 ${className}`}>
        {Array.from({ length: lignes + 1 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="squelette h-3.5 w-1/3 rounded" />
            <div className="squelette h-12 rounded-lg" />
          </div>
        ))}
      </div>
    );
  return (
    <div role="status" aria-label="Chargement" className={`flex flex-col gap-3 py-2 ${className}`}>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="squelette h-14 w-11 flex-none rounded" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="squelette h-4 rounded" style={{ width: `${78 - i * 9}%` }} />
            <div className="squelette h-3 w-2/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Chargement({ children, attente }: { children: React.ReactNode; attente?: React.ReactNode }) {
  return (
    <Suspense fallback={<ViewTransition exit="masque" default="none">{attente ?? <Attente />}</ViewTransition>}>
      <ViewTransition enter="revele" default="none">{children}</ViewTransition>
    </Suspense>
  );
}
