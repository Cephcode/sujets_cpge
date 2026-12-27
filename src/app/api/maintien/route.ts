// Route appelée chaque jour par le Cron Job Vercel (voir vercel.json) pour que
// le projet Supabase gratuit ne soit pas mis en veille faute d'activité.
// Protégée par CRON_SECRET : Vercel envoie « Authorization: Bearer <CRON_SECRET> ».
import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function autorise(entete: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !entete) return false;
  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(entete);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

export async function GET(request: Request) {
  if (!autorise(request.headers.get("authorization"))) {
    return new Response("Non autorisé", { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SECRET_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Vraie lecture et écriture dans une table : compte comme activité du projet.
  const { data, error } = await admin
    .from("maintien")
    .update({ dernier_passage: new Date().toISOString() })
    .eq("id", 1)
    .select("dernier_passage")
    .single();

  if (error || !data) {
    // Code 500 : l'échec apparaît dans les journaux de Vercel.
    console.error("maintien : échec de la lecture Supabase", error?.code, error?.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  return Response.json({ ok: true, dernier_passage: data.dernier_passage });
}
