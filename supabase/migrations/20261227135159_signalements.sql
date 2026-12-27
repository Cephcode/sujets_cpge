-- Phase 2, étape 11 : signalements et quarantaine (choix A du 27/12/2026).
-- 2 signalements d'élèves différents → document masqué ; le serveur déplace
-- ensuite ses fichiers dans le bucket privé « quarantaine ».

-- ---------------------------------------------------------------- Table
create type public.motif_signalement as enum
  ('doublon', 'hors_charte', 'illisible', 'donnees_personnelles', 'autre');

create table public.signalements (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  auteur_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  motif       public.motif_signalement not null,
  commentaire text check (length(commentaire) <= 500),
  traite      boolean not null default false,
  cree_le     timestamptz not null default now(),
  unique (document_id, auteur_id)  -- un signalement par élève et par document
);
create index signalements_auteur on public.signalements (auteur_id);
create index signalements_a_traiter on public.signalements (document_id) where not traite;

-- ---------------------------------------------------------------- Règles RLS
alter table public.signalements enable row level security;
revoke all on public.signalements from anon;
revoke truncate, references, trigger on public.signalements from authenticated;

-- Signaler : profil complet, à son nom, un document en ligne qui n'est pas le sien.
create policy "signalements : création par un élève au profil complet" on public.signalements
  for insert to authenticated
  with check (
    (select private.profil_complet())
    and auteur_id = (select auth.uid())
    and traite = false
    and exists (select 1 from public.documents d
                where d.id = document_id and d.statut in ('publie', 'valide')
                  and d.auteur_id <> (select auth.uid()))
  );
create policy "signalements : lecture par son auteur et les modérateurs" on public.signalements
  for select to authenticated
  using (auteur_id = (select auth.uid()) or (select private.est_moderateur()));
create policy "signalements : traitement par les modérateurs" on public.signalements
  for update to authenticated
  using ((select private.est_moderateur()))
  with check ((select private.est_moderateur()));
create policy "signalements : suppression par les modérateurs" on public.signalements
  for delete to authenticated
  using ((select private.est_moderateur()));

-- ---------------------------------------------------------------- Masquage automatique
-- security definer : l'élève qui signale n'a pas le droit de changer le statut ;
-- la fonction s'exécute avec les droits du propriétaire (traité comme modérateur
-- par le déclencheur des documents).
create function private.masquer_si_deux_signalements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct auteur_id) from public.signalements
      where document_id = new.document_id and not traite) >= 2 then
    update public.documents set statut = 'masque'
    where id = new.document_id and statut in ('publie', 'valide');
  end if;
  return null;
end;
$$;
revoke execute on function private.masquer_si_deux_signalements() from public, anon, authenticated;

create trigger signalements_masquage after insert on public.signalements
  for each row execute function private.masquer_si_deux_signalements();

-- ---------------------------------------------------------------- Quarantaine
-- Bucket PRIVÉ : les fichiers d'un document masqué n'ont plus de lien public.
-- Écriture par le serveur seulement (clé secrète) ; lecture et suppression par
-- les modérateurs (liens signés courts pour la revue, étape 12).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quarantaine', 'quarantaine', false, 52428800, array['application/pdf', 'image/webp']);

create policy "quarantaine : les modérateurs voient les fichiers" on storage.objects
  for select to authenticated
  using (bucket_id = 'quarantaine' and (select private.est_moderateur()));
create policy "quarantaine : les modérateurs suppriment les fichiers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'quarantaine' and (select private.est_moderateur()));
