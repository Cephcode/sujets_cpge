// Fondu entre deux pages (transitions de vue du navigateur, intégrées à React).
// Le modèle est recréé à chaque changement de rubrique : la page qui part
// s'efface vite, la nouvelle apparaît en douceur. Sans prise en charge par le
// navigateur, la page change simplement, sans animation.
import { ViewTransition } from "react";

export default function Modele({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter="page" exit="page" default="none">{children}</ViewTransition>;
}
