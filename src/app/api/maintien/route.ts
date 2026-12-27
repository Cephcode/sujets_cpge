// Route appelée chaque jour par le Cron Job Vercel (voir vercel.json) pour que
// le projet Supabase gratuit ne soit pas mis en veille faute d'activité.
// Protégée par CRON_SECRET : Vercel envoie « Authorization: Bearer <CRON_SECRET> ».
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { mettreEnQuarantaine } from "@/lib/quarantaine";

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

  const admin = createAdminClient();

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

  // Filet de sécurité : un document masqué ne doit plus avoir de fichier public
  // (si la mise en quarantaine immédiate a échoué). Sans effet si c'est déjà fait.
  const { data: masques } = await admin.from("documents")
    .select("fichier_chemin, corrige_chemin, apercu_chemin").eq("statut", "masque").limit(100);
  let quarantaine = 0;
  for (const d of masques ?? []) quarantaine += await mettreEnQuarantaine(d);

  return Response.json({ ok: true, dernier_passage: data.dernier_passage, fichiers_mis_en_quarantaine: quarantaine });
}
