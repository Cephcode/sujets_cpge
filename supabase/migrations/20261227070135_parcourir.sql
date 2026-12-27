-- Phase 2, étape 9 : Parcourir (recherche, filtres, pastilles de chapitres).

-- ---------------------------------------------------------------- Index manquant
create index documents_matiere on public.documents (matiere_id);

-- ---------------------------------------------------------------- Recherche
-- Titre normalisé (sans accents, minuscules) : « serie » trouve « Séries entières ».
-- Rempli par un déclencheur (unaccent n'est pas utilisable dans une colonne générée).
alter table public.documents add column titre_normalise text not null default '';

create function public.documents_titre_normalise() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.titre_normalise := public.normaliser_nom(new.titre);
  return new;
end;
$$;
-- Nommé pour s'exécuter après documents_avant_ecriture (ordre alphabétique),
-- donc sur le titre déjà nettoyé.
create trigger documents_titre_normalise before insert or update of titre on public.documents
  for each row execute function public.documents_titre_normalise();

update public.documents set titre_normalise = public.normaliser_nom(titre);

create index documents_titre_trgm on public.documents
  using gin (titre_normalise extensions.gin_trgm_ops);

grant select (titre_normalise) on public.documents to anon;

-- ---------------------------------------------------------------- Filtres
-- Années scolaires réellement présentes parmi les documents visibles (le filtre
-- « Année » se construit au fil des publications). security invoker : la RLS
-- s'applique, un visiteur ne compte que les documents en ligne.
create function public.annees_publiees() returns setof text
language sql stable security invoker set search_path = '' as $$
  select distinct annee_scolaire from public.documents
  where statut in ('publie', 'valide')
  order by annee_scolaire desc;
$$;

-- Pastilles de chapitres d'une matière, avec le nombre d'exercices en ligne.
create function public.chapitres_avec_compte(p_matiere text)
returns table (id uuid, nom text, nb bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.nom, count(d.id) as nb
  from public.chapitres c
  join public.documents d on d.chapitre_id = c.id and d.statut in ('publie', 'valide')
  where c.matiere_id = p_matiere
  group by c.id, c.nom
  order by c.nom;
$$;
