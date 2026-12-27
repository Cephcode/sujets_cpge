-- Corrections signalées par les contrôles de sécurité de Supabase (advisors) après
-- l'étape 2 :
--   1. Les fonctions « security definer » ne doivent pas être appelables par l'API
--      publique (/rest/v1/rpc/...) : on les range dans un schéma « private », non
--      exposé par l'API. Les règles RLS qui les utilisent continuent de fonctionner
--      (elles désignent les fonctions par leur identifiant, pas par leur nom).
--   2. Une seule règle permissive par table, par rôle et par action.

-- ---------------------------------------------------------------- 1. Schéma privé
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter function public.est_administrateur() set schema private;
alter function public.est_moderateur()     set schema private;
alter function public.profil_complet()     set schema private;
alter function public.roles_garder_un_admin() set schema private;

-- Les règles RLS sont évaluées avec les droits de l'utilisateur connecté : il doit
-- pouvoir exécuter les fonctions de droits, mais pas les visiteurs.
revoke execute on function private.est_administrateur(), private.est_moderateur(),
  private.profil_complet() from public, anon;
grant execute on function private.est_administrateur(), private.est_moderateur(),
  private.profil_complet() to authenticated;

-- Fonction de déclencheur : personne n'a besoin de l'exécuter directement.
revoke execute on function private.roles_garder_un_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Règles fusionnées
-- chapitres : une seule règle de création (modérateur, ou élève au profil complet
-- qui crée un chapitre « à vérifier » à son nom).
drop policy "chapitres : création par un élève au profil complet" on public.chapitres;
drop policy "chapitres : création par un modérateur" on public.chapitres;
create policy "chapitres : création" on public.chapitres
  for insert to authenticated
  with check (
    (select private.est_moderateur())
    or ((select private.profil_complet())
        and cree_par = (select auth.uid())
        and verifie = false)
  );

-- roles : la règle « for all » des administrateurs doublait la règle de lecture.
drop policy "roles : gestion par les administrateurs" on public.roles;
create policy "roles : attribution par les administrateurs" on public.roles
  for insert to authenticated
  with check ((select private.est_administrateur()));
create policy "roles : modification par les administrateurs" on public.roles
  for update to authenticated
  using ((select private.est_administrateur()))
  with check ((select private.est_administrateur()));
create policy "roles : retrait par les administrateurs" on public.roles
  for delete to authenticated
  using ((select private.est_administrateur()));
