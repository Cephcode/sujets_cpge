-- Phase 2, étape 8c : vignette de la 1re page (WebP, environ 10 à 20 Ko).
-- Les visiteurs voient l'aperçu sans télécharger PDF.js ni le PDF entier.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('apercus', 'apercus', true, 204800, array['image/webp']);  -- 200 Ko au plus

-- Même logique que le bucket documents : envoi par un élève au profil complet,
-- nom aléatoire <uuid>.webp, aucun remplacement ; l'auteur et les modérateurs
-- voient et suppriment.
create policy "apercus : envoi par un élève au profil complet" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'apercus'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and (select private.profil_complet())
  );
create policy "apercus : l'auteur et les modérateurs voient les fichiers" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'apercus'
    and (owner_id = (select auth.uid()::text) or (select private.est_moderateur()))
  );
create policy "apercus : l'auteur et les modérateurs suppriment les fichiers" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'apercus'
    and (owner_id = (select auth.uid()::text) or (select private.est_moderateur()))
  );

-- Le chemin de la vignette suit le même format que les autres fichiers.
alter table public.documents add constraint documents_apercu_chemin_format
  check (apercu_chemin ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$');

-- Publication : la vignette, si elle est fournie, doit aussi avoir été envoyée
-- par l'élève lui-même (même règle que pour le sujet et le corrigé).
drop policy "documents : publication par un élève au profil complet" on public.documents;
create policy "documents : publication par un élève au profil complet" on public.documents
  for insert to authenticated
  with check (
    (select private.profil_complet())
    and auteur_id = (select auth.uid())
    and statut = 'publie' and revu_par is null and revu_le is null and motif_retrait is null
    and exists (select 1 from storage.objects o
                where o.bucket_id = 'documents' and o.name = fichier_chemin
                  and o.owner_id = (select auth.uid())::text)
    and (corrige_chemin is null
         or exists (select 1 from storage.objects o
                    where o.bucket_id = 'documents' and o.name = corrige_chemin
                      and o.owner_id = (select auth.uid())::text))
    and (apercu_chemin is null
         or exists (select 1 from storage.objects o
                    where o.bucket_id = 'apercus' and o.name = apercu_chemin
                      and o.owner_id = (select auth.uid())::text))
  );

-- L'auteur ne peut pas changer la vignette après coup (comme le fichier).
create or replace function public.documents_avant_ecriture() returns trigger
language plpgsql set search_path = '' as $$
declare
  moderateur boolean := current_user in ('service_role', 'postgres')
                        or (select private.est_moderateur());
begin
  new.titre := regexp_replace(trim(new.titre), '\s+', ' ', 'g');

  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.auteur_id := old.auteur_id;
    new.cree_le := old.cree_le;
    new.modifie_le := now();

    if not moderateur then
      if new.statut <> old.statut or new.revu_par is distinct from old.revu_par
         or new.revu_le is distinct from old.revu_le
         or new.motif_retrait is distinct from old.motif_retrait then
        raise exception 'Seul un modérateur peut changer le statut d''un document.'
          using errcode = '42501';
      end if;
      if new.fichier_chemin <> old.fichier_chemin
         or new.corrige_chemin is distinct from old.corrige_chemin
         or new.apercu_chemin is distinct from old.apercu_chemin then
        raise exception 'Le fichier d''un document publié ne peut pas être remplacé.'
          using errcode = '42501';
      end if;
      if old.statut = 'valide' then
        new.statut := 'publie';
        new.revu_par := null;
        new.revu_le := null;
      end if;
    elsif new.statut <> old.statut and new.statut in ('valide', 'retire') then
      new.revu_par := auth.uid();
      new.revu_le := now();
    end if;
  end if;
  return new;
end;
$$;
