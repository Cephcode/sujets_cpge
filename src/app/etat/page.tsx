// Page de test du setup : vérifie, depuis le serveur, que le site communique
// avec Supabase. N'affiche que des états (OK / Échec), jamais de valeur.
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { roleConnecte } from "@/lib/moderation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "État du service | Sujets CPGE",
  robots: { index: false, follow: false },
};

type Verification = { libelle: string; ok: boolean };

async function verifier(): Promise<Verification[]> {
  await connection(); // à recalculer à chaque visite, jamais mis en cache

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publique = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const resultats: Verification[] = [];

  let authOk = false;
  try {
    const r = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publique ?? "" },
      cache: "no-store",
    });
    authOk = r.ok;
  } catch {}
  resultats.push({ libelle: "Clé publique acceptée par Supabase", ok: authOk });

  let stockageOk = false;
  try {
    const { data, error } = await createAdminClient().storage.getBucket("documents");
    stockageOk = !error && data?.public === true;
  } catch {}
  resultats.push({
    libelle: "Clé secrète acceptée (côté serveur) et bucket des documents trouvé",
    ok: stockageOk,
  });

  return resultats;
}

// Indique seulement si une session est lue par le serveur, jamais de qui il s'agit.
async function etatSession(): Promise<string> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    return data?.claims?.sub ? "connecté" : "visiteur";
  } catch {
    return "erreur de lecture";
  }
}

async function Resultats() {
  // Page de diagnostic réservée aux administrateurs (« Page introuvable » pour les autres).
  const role = await roleConnecte(await createClient());
  if (role?.role !== "administrateur") notFound();
  const [resultats, session] = await Promise.all([verifier(), etatSession()]);
  const toutOk = resultats.every((r) => r.ok);
  return (
    <>
      <ul className="space-y-2">
        {resultats.map((r) => (
          <li key={r.libelle} className="flex gap-3">
            <span className={r.ok ? "font-semibold text-vert-moyen" : "font-semibold text-red-700"}>
              {r.ok ? "OK" : "Échec"}
            </span>
            <span>{r.libelle}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4">
        Session lue par le serveur : <span data-session={session}>{session}</span>
      </p>
      <p className="mt-6 font-semibold">
        {toutOk ? "Le site communique avec Supabase." : "Au moins une vérification a échoué."}
      </p>
    </>
  );
}

export default function PageEtat() {
  return (
    <main className="mx-auto max-w-xl p-6 text-texte">
      <h1 className="mb-4 text-2xl font-bold text-vert">État du service</h1>
      <Suspense fallback={<p>Vérification en cours…</p>}>
        <Resultats />
      </Suspense>
    </main>
  );
}
