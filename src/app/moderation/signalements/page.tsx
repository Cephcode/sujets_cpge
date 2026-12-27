// Documents masqués après signalements : restaurer (fichiers remis en place) ou retirer.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roleConnecte } from "@/lib/moderation";
import { BoutonAction } from "@/components/moderation/BoutonAction";
import { restaurerDocument, retirerDocument } from "../actions";
import { MOTIFS } from "@/lib/signalements";

async function Liste() {
  const supabase = await createClient();
  if (!(await roleConnecte(supabase))) notFound();
  const { data: docs } = await supabase.from("documents")
    .select("id, titre, cpge_id, fichier_chemin, auteur_id, cree_le").eq("statut", "masque").order("cree_le");
  const liste = docs ?? [];
  const ids = liste.map((d) => d.id);
  const { data: signalements } = ids.length
    ? await supabase.from("signalements").select("document_id, auteur_id, motif, commentaire, cree_le").in("document_id", ids).order("cree_le")
    : { data: [] };
  const personnes = [...new Set([...liste.map((d) => d.auteur_id), ...(signalements ?? []).map((s) => s.auteur_id)])];
  const { data: profils } = personnes.length ? await supabase.from("profils").select("id, nom, prenom").in("id", personnes) : { data: [] };
  const nom = (id: string) => { const p = profils?.find((x) => x.id === id); return p ? `${p.prenom} ${p.nom}` : "un compte supprimé"; };

  // Liens temporaires (10 min) vers les fichiers en quarantaine : le rôle a été vérifié ci-dessus.
  const admin = createAdminClient();
  const liens = new Map<string, string>();
  for (const d of liste) {
    const { data } = await admin.storage.from("quarantaine").createSignedUrl(d.fichier_chemin, 600);
    if (data?.signedUrl) liens.set(d.id, data.signedUrl);
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">Signalements</h1>
        <p className="text-[15px] text-texte-doux">Documents masqués après au moins deux signalements. Leurs fichiers sont en quarantaine, sans lien public.</p>
      </div>
      {liste.length === 0 ? (
        <p className="rounded-xl border border-bordure bg-white p-6 text-center text-texte-doux">Aucun document en attente.</p>
      ) : liste.map((d) => (
        <article key={d.id} className="flex flex-col gap-3 rounded-xl border border-bordure bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="font-semibold">{d.titre}</span>
              <span className="text-[12.5px] text-texte-doux">Publié par {nom(d.auteur_id)}</span>
            </div>
            {liens.get(d.id)
              ? <a href={liens.get(d.id)} target="_blank" rel="noopener" className="text-sm font-semibold text-vert underline">Voir le fichier (lien valable 10 min)</a>
              : <span className="text-sm text-alerte">Fichier introuvable en quarantaine</span>}
          </div>
          <ul className="flex flex-col gap-2 border-t border-bordure pt-3">
            {(signalements ?? []).filter((s) => s.document_id === d.id).map((s, i) => (
              <li key={i} className="text-[14px]">
                <strong>{MOTIFS[s.motif] ?? s.motif}</strong> <span className="text-texte-doux">par {nom(s.auteur_id)}</span>
                {s.commentaire && <p className="mt-0.5 text-texte-moyen">« {s.commentaire} »</p>}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2">
            <BoutonAction action={retirerDocument.bind(null, d.id)} libelle="Retirer définitivement" style="danger"
              confirmation={`Retirer « ${d.titre} » ? Le document et ses fichiers seront définitivement supprimés.`} />
            <BoutonAction action={restaurerDocument.bind(null, d.id)} libelle="Restaurer (le document est correct)" />
          </div>
        </article>
      ))}
    </>
  );
}

export default function PageSignalements() {
  return <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}><Liste /></Suspense>;
}
