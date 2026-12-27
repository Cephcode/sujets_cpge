# Plan de développement : phase 2

Statut : **validé le 27/12/2026 par le responsable du projet**. Rien n'est encore appliqué : chaque migration sera montrée avant d'être appliquée. Le schéma et les
règles RLS ci-dessous seront transformés en migrations une fois validés, étape par étape.

Principes :
- Travail sur la branche `staging` (aperçus Vercel), fusion dans `main` avec l'accord du responsable du projet.
- Chaque étape est petite, se teste seule, et se termine par une vérification réelle et un commit.
- Chaque migration est montrée avant `supabase db push`. Chaque table a ses règles RLS **et** un
  script de test des droits (comme `scripts/verifier-stockage.mjs`), qui nettoie ce qu'il crée.
- Téléphone d'abord : on mesure le poids JavaScript de chaque page. Mesuré à l'étape 9 : le socle
  Next.js 16 + React pèse environ 175 Ko compressés sur toutes les pages (même la page de
  confidentialité), téléchargés une fois puis gardés en cache. Objectif révisé : ne rien ajouter
  de lourd au-dessus (pas de Supabase ni de PDF.js hors de Publier), HTML des pages sous 20 Ko.

---

## 1. Schéma de base de données proposé

### 1.1 Tables de référence

```sql
create table public.cpge (
  id   text primary key,          -- 'menapln', 'epo', '2ie', 'insup'
  nom  text not null,             -- 'CPGE du MENAPLN', 'École polytechnique de Ouagadougou', ...
  ordre smallint not null
);

create table public.matieres (
  id   text primary key,          -- 'maths', 'physique', 'chimie', 'si', 'info', 'francais', 'anglais'
  nom  text not null,
  ordre smallint not null
);

-- Filières. Le niveau (1re ou 2e année) découle de la filière.
create table public.filieres (
  id     text primary key,        -- 'mpsi', 'pcsi', 'mp2i', 'bcpst1', 'mp', 'pc', 'mpi', 'bcpst2'
  nom    text not null,           -- 'MPSI', 'BCPST 1', ...
  niveau smallint not null check (niveau in (1, 2)),
  ordre  smallint not null
);

-- Filières proposées par chaque CPGE (le formulaire ne propose que celles-ci).
create table public.cpge_filieres (
  cpge_id    text not null references public.cpge(id),
  filiere_id text not null references public.filieres(id),
  primary key (cpge_id, filiere_id)
);

-- Chapitres : créés par les élèves au fil des publications (pas de liste préétablie),
-- communs à toutes les filières d'une matière, vérifiés par les modérateurs.
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create table public.chapitres (
  id            uuid primary key default gen_random_uuid(),
  matiere_id    text not null references public.matieres(id),
  nom           text not null check (length(trim(nom)) between 3 and 80),
  nom_normalise text not null,      -- minuscules, sans accents ni espaces multiples (déclencheur)
  cree_par      uuid references auth.users(id) on delete set null,
  verifie       boolean not null default false,   -- false = « à vérifier » par un modérateur
  cree_le       timestamptz not null default now(),
  unique (matiere_id, nom_normalise)  -- « Séries entières » = « series  entieres »
);
create index on public.chapitres using gin (nom_normalise extensions.gin_trgm_ops);

create type public.type_epreuve as enum ('concours_blanc', 'ds', 'dm', 'interrogation');
```

Les CPGE, les matières, les filières et leur répartition par CPGE sont insérées par la
migration :

| CPGE | 1re année | 2e année |
|---|---|---|
| EPO | MPSI, PCSI, BCPST 1 | MP, PC, BCPST 2 |
| 2iE | MP2I | MPI |
| INSUP La Salle | MPSI, BCPST 1 | MP, BCPST 2 |
| CPGE du MENAPLN | MPSI | MP |

Chapitres :
- Saisie avec suggestions dans Publier : la liste des chapitres de la matière est chargée une
  fois, puis filtrée sur le téléphone à chaque lettre (sans accents ni majuscules), sans requête.
- Avant de créer un chapitre, la fonction `chapitres_proches(matiere, nom)` (similarité `pg_trgm`)
  propose les noms approchants : « Vouliez-vous dire... ? ». Création seulement après refus.
- Un déclencheur calcule `nom_normalise` (`lower(unaccent(...))`, espaces réduits).
- Les chapitres `verifie = false` apparaissent dans la revue hebdomadaire. La fonction
  `fusionner_chapitres(source, cible)` (modérateurs) déplace les exercices puis supprime le doublon.

### 1.2 Comptes, profils et rôles

```sql
-- Profil élève (sans l'INE). Créé à l'étape 2 de l'inscription.
create table public.profils (
  id                  uuid primary key references auth.users(id) on delete cascade,
  cpge_id             text not null references public.cpge(id),
  filiere_id          text not null references public.filieres(id),  -- donne aussi le niveau
  nom                 text not null check (length(trim(nom)) between 1 and 80),
  prenom              text not null check (length(trim(prenom)) between 1 and 80),
  charte_acceptee_le  timestamptz not null,
  cree_le             timestamptz not null default now(),
  modifie_le          timestamptz not null default now(),
  foreign key (cpge_id, filiere_id) references public.cpge_filieres(cpge_id, filiere_id)
);

-- INE dans une table à part : règles d'accès plus strictes que le profil.
create table public.profils_prives (
  id   uuid primary key references public.profils(id) on delete cascade,
  ine  text not null unique  -- format exact à confirmer (question ouverte), normalisé en majuscules
);

-- Rôles : absence de ligne = élève. Séparé du profil (un admin n'a pas besoin d'INE).
create type public.role_compte as enum ('moderateur', 'administrateur');
create table public.roles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  role         public.role_compte not null,
  attribue_par uuid references auth.users(id) on delete set null,
  attribue_le  timestamptz not null default now()
);

-- Fonctions utilisées par les règles RLS, dans le schéma « private » (non exposé par l'API),
-- security definer : lisent roles sans être bloquées.
create function private.est_administrateur() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles
                 where user_id = (select auth.uid()) and role = 'administrateur');
$$;

create function private.est_moderateur() returns boolean   -- vrai aussi pour un administrateur
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles where user_id = (select auth.uid()));
$$;

create function private.profil_complet() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils_prives where id = (select auth.uid()));
$$;
```

### 1.3 Documents

```sql
create type public.genre_document as enum ('sujet', 'exercice');
create type public.statut_document as enum (
  'publie',   -- visible, pas encore revu
  'valide',   -- visible, revu par un modérateur
  'masque',   -- 2 signalements : invisible, fichier en quarantaine, en attente de revue
  'retire'    -- retiré par un modérateur : invisible, fichier supprimé
);

create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  auteur_id       uuid not null references auth.users(id) on delete cascade,
  genre           public.genre_document not null,
  titre           text not null check (length(trim(titre)) between 3 and 160),
  cpge_id         text not null references public.cpge(id),
  filiere_id      text not null references public.filieres(id),  -- obligatoire, donne le niveau
  matiere_id      text not null references public.matieres(id),
  type_epreuve    public.type_epreuve,                          -- sujets seulement
  chapitre_id     uuid references public.chapitres(id),         -- exercices seulement
  annee_scolaire  text not null check (annee_scolaire ~ '^20[0-9]{2}-20[0-9]{2}$'),
  fichier_chemin  text not null unique,     -- '<uuid>.pdf' dans le bucket documents
  fichier_taille  integer not null,         -- octets, affiché « PDF, 1,2 Mo »
  fichier_pages   smallint,                 -- « Voir les 6 pages »
  corrige_chemin  text unique,              -- facultatif
  corrige_taille  integer,
  apercu_chemin   text,                     -- vignette de la 1re page (voir 1.5)
  statut          public.statut_document not null default 'publie',
  revu_par        uuid references auth.users(id) on delete set null,
  revu_le         timestamptz,
  motif_retrait   text,                     -- montré à l'auteur dans « Mon espace »
  cree_le         timestamptz not null default now(),
  modifie_le      timestamptz not null default now(),
  check ((genre = 'sujet' and type_epreuve is not null and chapitre_id is null)
      or (genre = 'exercice' and chapitre_id is not null and type_epreuve is null)),
  foreign key (cpge_id, filiere_id) references public.cpge_filieres(cpge_id, filiere_id)
);

create index on public.documents (statut, matiere_id, filiere_id, cree_le desc);
create index on public.documents (auteur_id);
```

### 1.4 Signalements

```sql
create type public.motif_signalement as enum
  ('doublon', 'hors_charte', 'illisible', 'donnees_personnelles', 'autre');

create table public.signalements (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  auteur_id    uuid not null references auth.users(id) on delete cascade,
  motif        public.motif_signalement not null,
  commentaire  text check (length(commentaire) <= 500),
  cree_le      timestamptz not null default now(),
  traite       boolean not null default false,
  unique (document_id, auteur_id)               -- un signalement par élève et par document
);
```

Un déclencheur `after insert` compte les signalements non traités : à partir de 2, il passe le
document de `publie` à `masque`. Le déplacement du fichier vers le bucket privé `quarantaine` est
fait juste après par l'action serveur (clé secrète), car la base ne peut pas déplacer un fichier.
Filet de sécurité : la tâche quotidienne `/api/maintien` vérifie aussi qu'aucun document `masque`
n'a encore son fichier dans le bucket public.

### 1.5 Stockage

| Bucket | Public | Contenu | Règles |
|---|---|---|---|
| `documents` (existe) | oui | PDF des sujets et corrigés, 50 Mo, `<uuid>.pdf` | Envoi : élève au profil complet. Suppression : auteur, modérateur, admin. Aucun remplacement. |
| `quarantaine` (à créer) | **non** | Fichiers des documents masqués | Lecture : modérateurs et admins (liens signés courts). Écriture : serveur uniquement. |
| `apercus` (proposé) | oui | Vignette WebP de la 1re page, environ 20 Ko | Générée à la publication : les visiteurs n'ont pas à charger PDF.js (environ 500 Ko) pour voir un aperçu. |

---

## 2. Règles de sécurité (RLS) proposées

Toutes les tables ont la RLS activée. `anon` = visiteur, `authenticated` = connecté. Les droits
« modérateur » valent aussi pour les administrateurs.

| Table | Lecture | Création | Modification | Suppression |
|---|---|---|---|---|
| `cpge`, `matieres`, `filieres`, `cpge_filieres` | tout le monde | admin | admin | admin |
| `chapitres` | tout le monde | élève au **profil complet** (`cree_par = auth.uid()`, `verifie = false`) | modérateurs (renommer, vérifier) | modérateurs (via `fusionner_chapitres`) |
| `profils` | soi-même, modérateurs (nom, prénom, CPGE pour la revue) | soi-même, une fois | soi-même (sauf `id`) ; admin | admin (avec le compte) |
| `profils_prives` (INE) | **soi-même et admins seulement** | soi-même, une fois | admin seulement (corriger un INE) | admin |
| `roles` | soi-même ; admins | admin | admin | admin (jamais son propre rôle s'il est le dernier admin) |
| `documents` | tout le monde si `statut in ('publie','valide')` ; l'auteur voit les siens quel que soit le statut ; modérateurs voient tout | élève au **profil complet**, `auteur_id = auth.uid()`, `statut = 'publie'` | auteur : titre et métadonnées seulement, si `publie`/`valide` ; modérateurs : `statut`, `revu_*`, `motif_retrait` | auteur ; modérateurs |
| `signalements` | l'auteur du signalement ; modérateurs | élève au profil complet, pas sur son propre document | modérateurs (`traite`) | modérateurs |
| `maintien` (existe) | personne (serveur) | personne | personne | personne |

Détails importants :
- Les visiteurs ne doivent pas voir `auteur_id` : on retire le droit de lecture de la table entière
  à `anon` et on ne lui accorde que les colonnes utiles (`grant select (id, genre, titre, ...)`),
  ou on passe par une vue `documents_publics` sans cette colonne.
- Les restrictions de colonnes pour l'auteur (il ne peut pas se mettre `valide` lui-même) se font
  par un déclencheur `before update` qui refuse le changement des colonnes de modération si
  l'utilisateur n'est pas modérateur.
- Les actions sensibles passent par des **actions serveur** qui revérifient le rôle avant
  d'utiliser la clé secrète : réinitialiser un mot de passe (`auth.admin.updateUserById`),
  supprimer un compte (fichiers d'abord, puis `auth.admin.deleteUser`, la cascade fait le reste),
  déplacer un fichier en quarantaine, supprimer le fichier d'un document retiré.
- Règles de stockage à ajouter sur `documents` : envoi seulement si `profil_complet()`, suppression
  par les modérateurs.
- Le type réel du fichier n'est vérifié par Supabase que d'après ce que déclare le navigateur :
  l'action serveur qui enregistre le document lit les premiers octets du fichier envoyé (`%PDF-`)
  et refuse le document sinon (le fichier est alors supprimé).

---

## 3. Étapes de la phase 2

Chaque étape : code, vérification réelle, commit, puis push sur `staging`.

| # | Étape | Vérification |
|---|---|---|
| 0 | Créer `staging`. Clients Supabase avec `@supabase/ssr` (navigateur, serveur, `src/proxy.ts` pour rafraîchir la session ; lire d'abord la doc Next.js 16 livrée). Police Archivo et couleurs dans le thème Tailwind. | Build, aperçu Vercel de `staging`, session conservée entre deux pages. |
| 1 | Migration : `cpge`, `matieres`, `filieres`, `cpge_filieres`, `chapitres` (normalisation, `pg_trgm`, `chapitres_proches`, `fusionner_chapitres`), `type_epreuve` + données de départ + RLS. | Script de test : lecture par un visiteur, écriture refusée ; doublon « Séries entières » / « series entieres » refusé ; suggestions de noms proches. |
| 2 | Migration : `profils`, `profils_prives`, `roles`, fonctions + RLS. | Script de test des droits (soi-même, autre élève, visiteur, admin), INE en double refusé. |
| 3 | Attribuer les 2 premiers administrateurs par une requête ponctuelle (`supabase db query`), **non commitée** (e-mails). | `roles` contient 2 lignes, vérifiées sans afficher les e-mails. |
| 4 | Connexion : page « Se connecter » (Google + e-mail), inscription par e-mail, route `/auth/callback` (flux PKCE), déconnexion. | Connexion Google et e-mail en local et sur l'aperçu `staging`. |
| 5 | Profil élève (étape 2 de l'inscription) + garde : tant que le profil est incomplet, redirection vers `/profil`. Écran mobile `MobileInscription` / `MobileProfil`. | Nouveau compte redirigé, profil enregistré, INE invisible ailleurs. |
| 6 | Migration : `documents` + RLS + déclencheurs + règles de stockage complétées. | Script de test des droits (visiteur, auteur, autre élève, modérateur, profil incomplet). |
| 7 | **Banc d'essai de la compression** (hors interface) sur les fichiers de `test-docs/`, dans un Web Worker : photo → PDF, PDF texte, PDF scanné. Comparer encodeur du navigateur et MozJPEG. | Tableau des poids avant/après et captures zoomées des symboles ; validation de la lisibilité par le responsable du projet. |
| 8 | Page **Publier** : choix sujet/exercice, métadonnées, compression, aperçu et poids, envoi direct du navigateur vers Storage, vignette, enregistrement par action serveur (contrôle `%PDF-`). | Publication réelle depuis un téléphone sur l'aperçu `staging`. |
| 9 | **Parcourir** et recherche (filtres matière, type, niveau, filière, CPGE, année ; recherche dans le titre), puis **Fiche** document (vignette, télécharger, corrigé, signaler). | Mesure du poids des pages, test sur téléphone et connexion lente simulée. |
| 10 | **Mon espace** : compteur, liste, statut de chaque document (dont « en attente de revue » et motif de retrait), modifier, supprimer (supprime aussi les fichiers). | Fichier réellement supprimé du bucket. |
| 11 | **Signalements** : formulaire, déclencheur, mise en quarantaine, contrôle dans `/api/maintien`. | 2 comptes de test : document masqué et lien public inaccessible (après le délai du cache). |
| 12 | **Modération** : revue de la semaine (compteur « 8 sur 23 »), signalements, documents retirés, valider / retirer / restaurer. Ce qui attend le modérateur est visible dès sa connexion. | Parcours complet avec un compte modérateur de test. |
| 13 | **Administration** : rôles (recherche par nom ou INE masqué), réinitialisation de mot de passe, suppression de compte. | Tests avec comptes de test, puis nettoyage. |
| 14 | Accueil final (maquette), page charte d'utilisation, alignement du style des écrans ordinateur. | Comparaison visuelle avec la maquette, sur téléphone et ordinateur. |
| 15 | Contrôle qualité : poids JS par page, cache, accessibilité, `/etat` supprimée ou protégée. | Rapport de mesures. |
| 16 | Mise en service : liste « À faire avant la mise en service » de `CLAUDE.md`, fusion dans `main`. | Site en production vérifié par le responsable du projet. |

---

## 4. Questions ouvertes (à poser au bon moment)

1. **Format de l'INE** au Burkina Faso (longueur, lettres, chiffres) : pour refuser les erreurs de
   saisie. Étape 2.
2. ~~Liste des chapitres~~ : tranché (créés par les élèves avec suggestions, vérifiés par les
   modérateurs). Filières de 2iE confirmées : MP2I et MPI.
3. **Années scolaires** proposées : depuis quelle année ? Étape 6.
4. **Texte de la charte d'utilisation**. Étape 14.
5. Un élève peut-il **modifier le fichier** d'un document déjà publié (nouveau fichier, ancien
   supprimé), ou seulement ses informations ? Étape 10.
6. Faut-il conserver une trace des documents retirés (titre, motif) pour l'écran « Documents
   retirés », et combien de temps ? Étape 12.
