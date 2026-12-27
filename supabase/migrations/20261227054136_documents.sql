-- Phase 2, étape 6 : documents (sujets et exercices), règles de sécurité,
-- fusion de chapitres, règles de stockage complétées.

-- ---------------------------------------------------------------- Schéma privé
-- Le serveur (clé secrète = rôle service_role) doit aussi pouvoir évaluer les
-- fonctions de droits utilisées par les déclencheurs.
grant usage on schema private to service_role;
grant execute on function private.est_administrateur(), private.est_moderateur(),
  private.profil_complet() to service_role;

-- ---------------------------------------------------------------- Types
create type public.genre_document as enum ('sujet', 'exercice');
create type public.statut_document as enum (
  'publie',   -- visible, pas encore revu
  'valide',   -- visible, revu par un modérateur
  'masque',   -- 2 signalements : invisible, fichier en quarantaine (étape 11)
  'retire'    -- retiré par un modérateur : invisible
);

-- ---------------------------------------------------------------- Table
create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  auteur_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  genre           public.genre_document not null,
  titre           text not null check (length(titre) between 3 and 160),
  cpge_id         text not null,
  filiere_id      text not null,
  matiere_id      text not null references public.matieres(id),
  type_epreuve    public.type_epreuve,
  chapitre_id     uuid references public.chapitres(id),
  annee_scolaire  text not null check (
    annee_scolaire ~ '^20[0-9]{2}-20[0-9]{2}$'
    and split_part(annee_scolaire, '-', 2)::int = split_part(annee_scolaire, '-', 1)::int + 1
  ),
  fichier_chemin  text not null unique check (fichier_chemin ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'),
  fichier_taille  integer not null check (fichier_taille between 1 and 52428800),
  fichier_pages   smallint check (fichier_pages between 1 and 2000),
  corrige_chemin  text unique check (corrige_chemin ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'),
  corrige_taille  integer check (corrige_taille between 1 and 52428800),
  apercu_chemin   text,
  statut          public.statut_document not null default 'publie',
  revu_par        uuid references auth.users(id) on delete set null,
  revu_le         timestamptz,
  motif_retrait   text check (length(motif_retrait) <= 500),
  cree_le         timestamptz not null default now(),
  modifie_le      timestamptz not null default now(),
  foreign key (cpge_id, filiere_id) references public.cpge_filieres(cpge_id, filiere_id),
  check ((genre = 'sujet' and type_epreuve is not null and chapitre_id is null)
      or (genre = 'exercice' and chapitre_id is not null and type_epreuve is null)),
  check ((corrige_chemin is null) = (corrige_taille is null))
);

create index documents_liste on public.documents (statut, matiere_id, filiere_id, cree_le desc);
create index documents_auteur on public.documents (auteur_id);
create index documents_chapitre on public.documents (chapitre_id);
create index documents_cpge_filiere on public.documents (cpge_id, filiere_id);
create index documents_revu_par on public.documents (revu_par);

-- ---------------------------------------------------------------- Déclencheurs
-- Le titre est nettoyé ; l'auteur ne peut jamais toucher aux colonnes de
-- modération ni changer de fichier ; un modérateur qui décide est enregistré.
create function public.documents_avant_ecriture() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- Le serveur (clé secrète) agit avec les droits d'un modérateur.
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
         or new.corrige_chemin is distinct from old.corrige_chemin then
        raise exception 'Le fichier d''un document publié ne peut pas être remplacé.'
          using errcode = '42501';
      end if;
      -- Un document déjà validé et modifié par son auteur repasse en revue.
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

create trigger documents_avant_ecriture before insert or update on public.documents
  for each row execute function public.documents_avant_ecriture();

-- ---------------------------------------------------------------- Droits de base
-- Visiteurs : lecture de certaines colonnes seulement (jamais l'auteur ni la
-- modération). Les élèves connectés lisent tout, filtré par la RLS.
revoke all on public.documents from anon;
grant select (id, genre, titre, cpge_id, filiere_id, matiere_id, type_epreuve, chapitre_id,
              annee_scolaire, fichier_chemin, fichier_taille, fichier_pages, corrige_chemin,
              corrige_taille, apercu_chemin, statut, cree_le)
  on public.documents to anon;
revoke truncate, references, trigger on public.documents from authenticated;

-- ---------------------------------------------------------------- Règles RLS
alter table public.documents enable row level security;

create policy "documents : lecture par les visiteurs" on public.documents
  for select to anon
  using (statut in ('publie', 'valide'));

create policy "documents : lecture par les comptes" on public.documents
  for select to authenticated
  using (
    statut in ('publie', 'valide')
    or auteur_id = (select auth.uid())
    or (select private.est_moderateur())
  );

-- Publication : élève au profil complet, à son nom, statut initial, et seulement
-- avec des fichiers qu'il a lui-même envoyés dans le bucket.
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
  );

create policy "documents : modification par l'auteur ou un modérateur" on public.documents
  for update to authenticated
  using (
    (auteur_id = (select auth.uid()) and statut in ('publie', 'valide'))
    or (select private.est_moderateur())
  )
  with check (
    (auteur_id = (select auth.uid()) and statut in ('publie', 'valide'))
    or (select private.est_moderateur())
  );

create policy "documents : suppression par l'auteur ou un modérateur" on public.documents
  for delete to authenticated
  using (auteur_id = (select auth.uid()) or (select private.est_moderateur()));

-- ---------------------------------------------------------------- Fusion de chapitres
-- Modérateurs : déplace les exercices du chapitre source vers la cible (même
-- matière), supprime le doublon et marque la cible comme vérifiée.
-- security invoker : les règles RLS des modérateurs s'appliquent.
create function public.fusionner_chapitres(p_source uuid, p_cible uuid) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  deplaces integer;
begin
  if not (select private.est_moderateur()) then
    raise exception 'Réservé aux modérateurs.' using errcode = '42501';
  end if;
  if p_source = p_cible then
    raise exception 'Choisissez deux chapitres différents.' using errcode = '22023';
  end if;
  if (select matiere_id from public.chapitres where id = p_source)
     is distinct from (select matiere_id from public.chapitres where id = p_cible) then
    raise exception 'Les deux chapitres doivent exister et appartenir à la même matière.'
      using errcode = '22023';
  end if;

  update public.documents set chapitre_id = p_cible where chapitre_id = p_source;
  get diagnostics deplaces = row_count;
  delete from public.chapitres where id = p_source;
  update public.chapitres set verifie = true where id = p_cible;
  return deplaces;
end;
$$;
revoke execute on function public.fusionner_chapitres(uuid, uuid) from public, anon;
grant execute on function public.fusionner_chapitres(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- Stockage
-- Envoi réservé aux profils complets ; modérateurs : voir et supprimer tous les
-- fichiers du bucket (pour retirer un document).
drop policy "documents : envoi par un utilisateur connecté" on storage.objects;
create policy "documents : envoi par un élève au profil complet" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'
    and (select private.profil_complet())
  );

drop policy "documents : l'auteur voit ses fichiers" on storage.objects;
create policy "documents : l'auteur et les modérateurs voient les fichiers" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (owner_id = (select auth.uid()::text) or (select private.est_moderateur()))
  );

drop policy "documents : l'auteur supprime ses fichiers" on storage.objects;
create policy "documents : l'auteur et les modérateurs suppriment les fichiers" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (owner_id = (select auth.uid()::text) or (select private.est_moderateur()))
  );

-- ---------------------------------------------------------------- Droits superflus
-- TRUNCATE ignore la RLS : retiré partout (l'API ne l'expose pas, double verrou).
revoke truncate, references, trigger on public.profils, public.profils_prives, public.roles,
  public.chapitres from anon, authenticated;
