// Page de test du setup : vérifie, depuis le serveur, que le site communique
// avec Supabase. N'affiche que des états (OK / Échec), jamais de valeur.
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const metadata: Metadata = {
  title: "État du service | Sujets CPGE",
  robots: { index: false, follow: false },
};

type Verification = { libelle: string; ok: boolean };

async function verifier(): Promise<Verification[]> {
  await connection(); // à recalculer à chaque visite, jamais mis en cache

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publique = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secrete = process.env.SUPABASE_SECRET_KEY;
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
    const admin = createClient(url ?? "", secrete ?? "", {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.storage.getBucket("documents");
    stockageOk = !error && data?.public === true;
  } catch {}
  resultats.push({
    libelle: "Clé secrète acceptée (côté serveur) et bucket des documents trouvé",
    ok: stockageOk,
  });

  return resultats;
}

async function Resultats() {
  const resultats = await verifier();
  const toutOk = resultats.every((r) => r.ok);
  return (
    <>
      <ul className="space-y-2">
        {resultats.map((r) => (
          <li key={r.libelle} className="flex gap-3">
            <span className={r.ok ? "font-semibold text-[#157A4B]" : "font-semibold text-red-700"}>
              {r.ok ? "OK" : "Échec"}
            </span>
            <span>{r.libelle}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 font-semibold">
        {toutOk ? "Le site communique avec Supabase." : "Au moins une vérification a échoué."}
      </p>
    </>
  );
}

export default function PageEtat() {
  return (
    <main className="mx-auto max-w-xl p-6 text-[#12211B]">
      <h1 className="mb-4 text-2xl font-bold text-[#0E5A3A]">État du service</h1>
      <Suspense fallback={<p>Vérification en cours…</p>}>
        <Resultats />
      </Suspense>
    </main>
  );
}
