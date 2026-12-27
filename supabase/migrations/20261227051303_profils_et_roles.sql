-- Phase 2, étape 2 : profils élèves, INE, rôles, fonctions de droits.
-- Ouvre aussi la création de chapitres aux élèves au profil complet.

-- ---------------------------------------------------------------- Utilitaires
create function public.maj_modifie_le() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.modifie_le := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- Profils
-- Profil élève, sans l'INE. Le niveau découle de la filière.
create table public.profils (
  id                 uuid primary key references auth.users(id) on delete cascade,
  cpge_id            text not null,
  filiere_id         text not null,
  nom                text not null check (length(nom) between 1 and 80),
  prenom             text not null check (length(prenom) between 1 and 80),
  charte_acceptee_le timestamptz not null,
  cree_le            timestamptz not null default now(),
  modifie_le         timestamptz not null default now(),
  foreign key (cpge_id, filiere_id) references public.cpge_filieres(cpge_id, filiere_id)
);
create index profils_cpge_filiere on public.profils (cpge_id, filiere_id);

create function public.profils_avant_ecriture() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.nom := regexp_replace(trim(new.nom), '\s+', ' ', 'g');
  new.prenom := regexp_replace(trim(new.prenom), '\s+', ' ', 'g');
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.cree_le := old.cree_le;
  end if;
  return new;
end;
$$;
create trigger profils_avant_ecriture before insert or update on public.profils
  for each row execute function public.profils_avant_ecriture();
create trigger profils_modifie_le before update on public.profils
  for each row execute function public.maj_modifie_le();

-- INE : table à part, règles plus strictes (l'élève et les administrateurs seulement).
-- Format : la lettre N suivie de 11 chiffres. Saisie nettoyée (espaces, majuscule).
create table public.profils_prives (
  id  uuid primary key references public.profils(id) on delete cascade,
  ine text not null unique check (ine ~ '^N[0-9]{11}$')
);

create function public.profils_prives_avant_ecriture() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.ine := upper(regexp_replace(new.ine, '\s', '', 'g'));
  if tg_op = 'UPDATE' then
    new.id := old.id;
  end if;
  return new;
end;
$$;
create trigger profils_prives_avant_ecriture before insert or update on public.profils_prives
  for each row execute function public.profils_prives_avant_ecriture();

-- ---------------------------------------------------------------- Rôles
-- Absence de ligne = élève. Séparé du profil : un administrateur n'a pas besoin d'INE.
create type public.role_compte as enum ('moderateur', 'administrateur');

create table public.roles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  role         public.role_compte not null,
  attribue_par uuid default auth.uid() references auth.users(id) on delete set null,
  attribue_le  timestamptz not null default now()
);
create index roles_attribue_par on public.roles (attribue_par);

-- Il doit toujours rester au moins un administrateur. Exception : la suppression
-- du compte lui-même (cascade depuis auth.users), décidée par une action serveur.
create function public.roles_garder_un_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'administrateur'
     and (tg_op = 'DELETE' or new.role <> 'administrateur')
     and exists (select 1 from auth.users where id = old.user_id)
     and not exists (select 1 from public.roles
                     where role = 'administrateur' and user_id <> old.user_id) then
    raise exception 'Impossible : il doit rester au moins un administrateur.'
      using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger roles_garder_un_admin before update or delete on public.roles
  for each row execute function public.roles_garder_un_admin();

-- ---------------------------------------------------------------- Fonctions de droits
-- security definer : lisent roles / profils_prives sans être bloquées par la RLS.
-- Elles ne renseignent que sur l'utilisateur qui les appelle.
create function public.est_administrateur() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles
                 where user_id = (select auth.uid()) and role = 'administrateur');
$$;

create function public.est_moderateur() returns boolean  -- vrai aussi pour un administrateur
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles where user_id = (select auth.uid()));
$$;

create function public.profil_complet() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils_prives where id = (select auth.uid()));
$$;

-- Étape 2 de l'inscription : profil et INE enregistrés ensemble (une seule
-- transaction), pour ne jamais laisser de profil sans INE. security invoker :
-- les règles RLS s'appliquent comme pour un insert direct.
create function public.enregistrer_profil(
  p_cpge text, p_filiere text, p_nom text, p_prenom text, p_ine text, p_charte boolean
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.' using errcode = '42501';
  end if;
  if p_charte is not true then
    raise exception 'La charte doit être acceptée.' using errcode = '23514';
  end if;
  insert into public.profils (id, cpge_id, filiere_id, nom, prenom, charte_acceptee_le)
  values (auth.uid(), p_cpge, p_filiere, p_nom, p_prenom, now());
  insert into public.profils_prives (id, ine) values (auth.uid(), p_ine);
end;
$$;

-- ---------------------------------------------------------------- Règles RLS
alter table public.profils        enable row level security;
alter table public.profils_prives enable row level security;
alter table public.roles          enable row level security;

-- Aucun droit pour les visiteurs sur ces tables.
revoke all on public.profils, public.profils_prives, public.roles from anon;

-- profils : soi-même ; modérateurs en lecture (revue) ; administrateurs en écriture.
create policy "profils : lecture par soi-même et les modérateurs" on public.profils
  for select to authenticated
  using (id = (select auth.uid()) or (select public.est_moderateur()));
create policy "profils : création par soi-même" on public.profils
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profils : modification par soi-même ou un administrateur" on public.profils
  for update to authenticated
  using (id = (select auth.uid()) or (select public.est_administrateur()))
  with check (id = (select auth.uid()) or (select public.est_administrateur()));
create policy "profils : suppression par un administrateur" on public.profils
  for delete to authenticated
  using ((select public.est_administrateur()));

-- profils_prives (INE) : lecture par soi-même et les administrateurs SEULEMENT.
-- Création par soi-même une seule fois ; modification par un administrateur seulement.
create policy "ine : lecture par soi-même et les administrateurs" on public.profils_prives
  for select to authenticated
  using (id = (select auth.uid()) or (select public.est_administrateur()));
create policy "ine : création par soi-même" on public.profils_prives
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy "ine : modification par un administrateur" on public.profils_prives
  for update to authenticated
  using ((select public.est_administrateur()))
  with check ((select public.est_administrateur()));
create policy "ine : suppression par un administrateur" on public.profils_prives
  for delete to authenticated
  using ((select public.est_administrateur()));

-- roles : chacun voit le sien ; les administrateurs voient et gèrent tout.
create policy "roles : lecture par soi-même et les administrateurs" on public.roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.est_administrateur()));
create policy "roles : gestion par les administrateurs" on public.roles
  for all to authenticated
  using ((select public.est_administrateur()))
  with check ((select public.est_administrateur()));

-- ---------------------------------------------------------------- Chapitres
-- Création par un élève au profil complet (non vérifié, à son nom) ou par un
-- modérateur ; renommage, vérification et suppression par les modérateurs.
alter table public.chapitres alter column cree_par set default auth.uid();
grant insert, update, delete on public.chapitres to authenticated;

create policy "chapitres : création par un élève au profil complet" on public.chapitres
  for insert to authenticated
  with check (
    (select public.profil_complet())
    and cree_par = (select auth.uid())
    and verifie = false
  );
create policy "chapitres : création par un modérateur" on public.chapitres
  for insert to authenticated
  with check ((select public.est_moderateur()));
create policy "chapitres : modification par un modérateur" on public.chapitres
  for update to authenticated
  using ((select public.est_moderateur()))
  with check ((select public.est_moderateur()));
create policy "chapitres : suppression par un modérateur" on public.chapitres
  for delete to authenticated
  using ((select public.est_moderateur()));

-- ---------------------------------------------------------------- Index (contrôles Supabase)
create index chapitres_cree_par on public.chapitres (cree_par);
create index cpge_filieres_filiere on public.cpge_filieres (filiere_id);
