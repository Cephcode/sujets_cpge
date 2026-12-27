-- Table technique pour éviter la mise en veille du projet Supabase gratuit.
-- Une seule ligne. La route /api/maintien (appelée chaque jour par un Cron Job
-- Vercel) la lit et y note l'heure de son passage, avec la clé secrète.
--
-- RLS activée et AUCUNE règle : ni les visiteurs ni les élèves ne peuvent la
-- lire ou la modifier. Seul le code serveur (clé secrète) y accède.

create table public.maintien (
  id smallint primary key default 1 check (id = 1),
  dernier_passage timestamptz not null default now()
);

comment on table public.maintien is
  'Anti-mise en veille : mise à jour chaque jour par le Cron Job Vercel (/api/maintien).';

alter table public.maintien enable row level security;

-- Double sécurité : aucun droit pour les rôles publics de l'API.
revoke all on table public.maintien from anon, authenticated;

insert into public.maintien default values;
