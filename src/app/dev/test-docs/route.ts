// Route de TEST, active seulement en développement (`npm run dev`) : sert un
// fichier de test-docs/ (GET ?f=nom) et enregistre un résultat de compression
// dans test-docs/resultats/ (POST ?nom=...). En production : 404.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

const actif = process.env.NODE_ENV === "development";
const introuvable = () => new Response("Introuvable", { status: 404 });

export async function GET(request: Request) {
  if (!actif) return introuvable();
  const nom = basename(new URL(request.url).searchParams.get("f") ?? "");
  try {
    return new Response(await readFile(join(process.cwd(), "test-docs", nom)), {
      headers: { "content-type": "application/octet-stream" },
    });
  } catch {
    return introuvable();
  }
}

export async function POST(request: Request) {
  if (!actif) return introuvable();
  const nom = basename(new URL(request.url).searchParams.get("nom") ?? "");
  if (!/^navigateur-[A-Za-z0-9._-]+$/.test(nom)) return introuvable();
  const dossier = join(process.cwd(), "test-docs", "resultats");
  await mkdir(dossier, { recursive: true });
  await writeFile(join(dossier, nom), Buffer.from(await request.arrayBuffer()));
  return Response.json({ ok: true });
}
