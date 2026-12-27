// Page de TEST du module de compression, active seulement en développement.
// Ex. : /dev/compression?f=photo.jpg  ou  ?f=a.jpg,b.jpg (plusieurs photos).
import { notFound } from "next/navigation";
import { TestCompression } from "./TestCompression";

export default function PageTestCompression() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <TestCompression />;
}
