-- Phase 2, étape 1 : tables de référence (CPGE, matières, filières, chapitres).
-- Lecture ouverte à tous. Aucune écriture par l'API pour l'instant :
--   - création de chapitres par les élèves au profil complet : étape 2 (profils) ;
--   - renommage et fusion par les modérateurs : étapes 2 et 6 (rôles, documents).

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- CPGE
create table public.cpge (
  id        text primary key,
  nom       text not null,
  nom_court text not null,
  ordre     smallint not null
);

insert into public.cpge (id, nom, nom_court, ordre) values
  ('menapln', 'CPGE du MENAPLN',                      'MENAPLN', 1),
  ('epo',     'École polytechnique de Ouagadougou',   'EPO',     2),
  ('2ie',     'Institut International d''Ingénierie de l''Eau et de l''Environnement', '2iE', 3),
  ('insup',   'INSUP La Salle',                       'INSUP',   4);

-- ---------------------------------------------------------------- Matières
create table public.matieres (
  id    text primary key,
  nom   text not null,
  ordre smallint not null
);

insert into public.matieres (id, nom, ordre) values
  ('maths',    'Mathématiques',           1),
  ('physique', 'Physique',                2),
  ('chimie',   'Chimie',                  3),
  ('si',       'Sciences de l''ingénieur', 4),
  ('info',     'Informatique',            5),
  ('francais', 'Français',                6),
  ('anglais',  'Anglais',                 7);

-- ---------------------------------------------------------------- Filières
-- Le niveau (1re ou 2e année) découle de la filière.
create table public.filieres (
  id     text primary key,
  nom    text not null,
  niveau smallint not null check (niveau in (1, 2)),
  ordre  smallint not null
);

insert into public.filieres (id, nom, niveau, ordre) values
  ('mpsi',   'MPSI',    1, 1),
  ('pcsi',   'PCSI',    1, 2),
  ('mp2i',   'MP2I',    1, 3),
  ('bcpst1', 'BCPST 1', 1, 4),
  ('mp',     'MP',      2, 5),
  ('pc',     'PC',      2, 6),
  ('mpi',    'MPI',     2, 7),
  ('bcpst2', 'BCPST 2', 2, 8);

-- Filières proposées par chaque CPGE (confirmées le 27/12/2026).
create table public.cpge_filieres (
  cpge_id    text not null references public.cpge(id),
  filiere_id text not null references public.filieres(id),
  primary key (cpge_id, filiere_id)
);

insert into public.cpge_filieres (cpge_id, filiere_id) values
  ('epo', 'mpsi'), ('epo', 'pcsi'), ('epo', 'bcpst1'),
  ('epo', 'mp'),   ('epo', 'pc'),   ('epo', 'bcpst2'),
  ('2ie', 'mp2i'), ('2ie', 'mpi'),
  ('insup', 'mpsi'), ('insup', 'bcpst1'), ('insup', 'mp'), ('insup', 'bcpst2'),
  ('menapln', 'mpsi'), ('menapln', 'mp');

-- ---------------------------------------------------------------- Types d'épreuve
create type public.type_epreuve as enum ('concours_blanc', 'ds', 'dm', 'interrogation');

-- ---------------------------------------------------------------- Chapitres
-- Normalisation : sans accents, minuscules, espaces réduits.
-- « Séries  Entières » et « series entieres » donnent « series entieres ».
create function public.normaliser_nom(texte text) returns text
language sql stable set search_path = '' as $$
  select lower(regexp_replace(trim(extensions.unaccent(texte)), '\s+', ' ', 'g'));
$$;

-- Chapitres créés par les élèves au fil des publications, communs à toutes les
-- filières d'une matière, vérifiés ensuite par les modérateurs.
create table public.chapitres (
  id            uuid primary key default gen_random_uuid(),
  matiere_id    text not null references public.matieres(id),
  nom           text not null check (length(nom) between 3 and 80),
  nom_normalise text not null,
  cree_par      uuid references auth.users(id) on delete set null,
  verifie       boolean not null default false,
  cree_le       timestamptz not null default now(),
  unique (matiere_id, nom_normalise)
);

create index chapitres_nom_trgm on public.chapitres
  using gin (nom_normalise extensions.gin_trgm_ops);

-- Nettoie le nom saisi et calcule nom_normalise (impossible à fixer à la main).
create function public.chapitres_avant_ecriture() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.nom := regexp_replace(trim(new.nom), '\s+', ' ', 'g');
  new.nom_normalise := public.normaliser_nom(new.nom);
  return new;
end;
$$;

create trigger chapitres_avant_ecriture
before insert or update of nom on public.chapitres
for each row execute function public.chapitres_avant_ecriture();

-- « Vouliez-vous dire... ? » : chapitres de la matière proches du nom saisi.
create function public.chapitres_proches(p_matiere text, p_nom text)
returns table (id uuid, nom text, similarite real)
language sql stable set search_path = '' as $$
  select c.id, c.nom,
         extensions.similarity(c.nom_normalise, public.normaliser_nom(p_nom)) as similarite
  from public.chapitres c
  where c.matiere_id = p_matiere
    and (extensions.similarity(c.nom_normalise, public.normaliser_nom(p_nom)) > 0.3
         or c.nom_normalise like '%' || public.normaliser_nom(p_nom) || '%')
  order by similarite desc
  limit 5;
$$;

-- ---------------------------------------------------------------- Sécurité
alter table public.cpge          enable row level security;
alter table public.matieres      enable row level security;
alter table public.filieres      enable row level security;
alter table public.cpge_filieres enable row level security;
alter table public.chapitres     enable row level security;

create policy "cpge : lecture pour tous" on public.cpge
  for select to anon, authenticated using (true);
create policy "matieres : lecture pour tous" on public.matieres
  for select to anon, authenticated using (true);
create policy "filieres : lecture pour tous" on public.filieres
  for select to anon, authenticated using (true);
create policy "cpge_filieres : lecture pour tous" on public.cpge_filieres
  for select to anon, authenticated using (true);
create policy "chapitres : lecture pour tous" on public.chapitres
  for select to anon, authenticated using (true);

-- Double verrou : aucun droit d'écriture pour les rôles publics de l'API sur les
-- tables figées. (Les droits sur chapitres seront ouverts à l'étape 2, avec RLS.)
revoke insert, update, delete, truncate on public.cpge, public.matieres,
  public.filieres, public.cpge_filieres from anon, authenticated;
revoke insert, update, delete, truncate on public.chapitres from anon, authenticated;
