// Comptes et rôles (administrateurs seulement) : recherche par nom, e-mail ou INE ;
// sans recherche, l'équipe de modération actuelle.
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { roleConnecte } from "@/lib/moderation";
import { CarteCompte, type Compte } from "@/components/moderation/CarteCompte";

const MAX = 20;

async function Liste({ parametres }: { parametres: PageProps<"/moderation/comptes">["searchParams"] }) {
  const supabase = await createClient();
  const r = await roleConnecte(supabase);
  if (r?.role !== "administrateur") notFound();
  const q = (typeof (await parametres).q === "string" ? ((await parametres).q as string) : "").trim().slice(0, 80);

  // Le rôle administrateur est vérifié : la clé secrète sert à lire les e-mails
  // (système de comptes) et à chercher dans tous les profils.
  const admin = createAdminClient();
  const ids = new Set<string>();
  if (!q) {
    const { data } = await admin.from("roles").select("user_id");
    data?.forEach((x) => ids.add(x.user_id));
  } else if (/^n\s*\d/i.test(q)) {
    const { data } = await admin.from("profils_prives").select("id").eq("ine", q.replace(/\s/g, "").toUpperCase());
    data?.forEach((x) => ids.add(x.id));
  } else {
    // Caractères de la syntaxe des filtres (virgule, parenthèses, guillemets) retirés :
    // le texte tapé ne doit jamais pouvoir ajouter une condition au filtre.
    const motif = `%${q.replace(/[,()"\\]/g, " ").replace(/[%_]/g, (c) => `\\${c}`)}%`;
    const { data } = await admin.from("profils").select("id").or(`nom.ilike.${motif},prenom.ilike.${motif}`).limit(MAX);
    data?.forEach((x) => ids.add(x.id));
    if (q.includes("@") || ids.size < MAX) {
      // Recherche dans les e-mails, page par page (suffisant pour quelques milliers de comptes).
      for (let page = 1; page <= 10 && ids.size < MAX; page++) {
        const { data: u } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        u.users.filter((x) => x.email?.toLowerCase().includes(q.toLowerCase())).forEach((x) => ids.add(x.id));
        if (u.users.length < 1000) break;
      }
    }
  }

  const liste = [...ids].slice(0, MAX);
  const utilisateurs = (await Promise.all(liste.map((id) => admin.auth.admin.getUserById(id)))).map((x) => x.data.user).filter(Boolean) as User[];
  const [{ data: profils }, { data: prives }, { data: roles }, { data: docs }, { data: cpge }, { data: filieres }] = await Promise.all([
    admin.from("profils").select("id, nom, prenom, cpge_id, filiere_id").in("id", liste),
    admin.from("profils_prives").select("id, ine").in("id", liste),
    admin.from("roles").select("user_id, role").in("user_id", liste),
    admin.from("documents").select("auteur_id").in("auteur_id", liste),
    admin.from("cpge").select("id, nom_court"),
    admin.from("filieres").select("id, nom"),
  ]);
  const comptes: Compte[] = utilisateurs.map((u) => {
    const p = profils?.find((x) => x.id === u.id);
    const ine = prives?.find((x) => x.id === u.id)?.ine;
    return {
      id: u.id,
      email: u.email ?? "",
      nom: p ? `${p.prenom} ${p.nom}` : null,
      cpge: p ? cpge?.find((c) => c.id === p.cpge_id)?.nom_court ?? null : null,
      filiere: p ? filieres?.find((f) => f.id === p.filiere_id)?.nom ?? null : null,
      ineMasque: ine ? `••••••${ine.slice(-4)}` : null,
      role: roles?.find((x) => x.user_id === u.id)?.role ?? "eleve",
      parEmail: !!u.identities?.some((i) => i.provider === "email"),
      parGoogle: !!u.identities?.some((i) => i.provider === "google"),
      moi: u.id === r.userId,
      documents: (docs ?? []).filter((d) => d.auteur_id === u.id).length,
    };
  });

  return (
    <>
      <form className="flex gap-2">
        <label className="sr-only" htmlFor="q">Chercher un compte</label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Nom, prénom, e-mail ou INE"
          className="h-11 min-w-0 flex-1 rounded-lg border border-bordure-champ bg-white px-3 text-[15px]" />
        <button type="submit" className="h-11 rounded-lg bg-vert px-4 font-semibold text-white">Chercher</button>
      </form>
      <h2 className="font-semibold">{q ? `Résultats pour « ${q} » (${comptes.length})` : "Équipe de modération"}</h2>
      {comptes.length === 0
        ? <p className="rounded-xl border border-bordure bg-white p-6 text-center text-texte-doux">Aucun compte trouvé.</p>
        : comptes.map((c) => <CarteCompte key={c.id} compte={c} />)}
    </>
  );
}

export default function PageComptes({ searchParams }: PageProps<"/moderation/comptes">) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">Comptes et rôles</h1>
        <p className="text-[15px] text-texte-doux">Nommer les modérateurs, réinitialiser un mot de passe, corriger un INE, supprimer un compte.</p>
      </div>
      <Suspense fallback={<p className="text-texte-doux">Chargement…</p>}><Liste parametres={searchParams} /></Suspense>
    </>
  );
}
