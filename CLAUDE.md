@AGENTS.md

# Sujets CPGE : mémo de travail

Site où les élèves des quatre CPGE du Burkina Faso (CPGE du MENAPLN, EPO, 2iE, INSUP La Salle)
partagent et téléchargent des sujets (DS, DM, concours blancs, interrogations) et des exercices
classés par chapitre. Commandé par le bureau des CPGE de l'EPO. Utilisé surtout **sur téléphone,
avec une connexion lente et un forfait limité** : léger, rapide, mobile d'abord.

Phase 1 (setup) terminée le 27/12/2026. Phase 2 (développement) : voir `docs/PLAN.md`.

## Règles de travail avec le responsable du projet

1. Ne rien supposer. Il manque une information : demander. Deux choix possibles : présenter les
   conséquences et une recommandation, puis attendre. Ne jamais inventer un nom, un identifiant,
   une adresse, une clé ou une version.
2. Vérifier soi-même par une commande de lecture avant de poser une question.
3. Une seule étape à la fois. Il exécute, répond « fait », on vérifie, puis on continue.
4. Quand il doit agir sur un site : adresse, chemin des menus, ce qu'il doit voir, forme de la
   valeur (jamais la valeur), où la coller. Format : Étape / Pourquoi / Où aller / Quoi faire /
   À quoi ça ressemble / Où le mettre / Quand c'est fait.
5. Expliquer pourquoi, en une ou deux phrases.
6. Demander l'accord avant toute action qui modifie quelque chose (installer un paquet, créer ou
   lier un projet, toucher à la base Supabase, déployer). Exceptions : lectures et commits locaux.
7. Ne rien détruire : pas de suppression, de `reset`, de `push --force` ni d'écrasement sans accord.
8. Vérifier les commandes avec `--help` sur la version installée ou dans la documentation
   officielle. Pour Next.js : lire `node_modules/next/dist/docs/` (voir AGENTS.md).
9. Être honnête : un test échoue, le dire avec le message ; non vérifié, le dire.
10. Parler en français. Code en anglais possible, tous les textes du site en français.
    Dans les textes du site : pas de tirets longs, pas de dégradés. Animations : voir « Design ».

## Secrets

- Ne jamais demander de coller une clé ou un mot de passe dans la conversation. Il les colle
  lui-même dans `.env` ou dans les tableaux de bord.
- Ne jamais afficher une valeur secrète. Pour contrôler `.env` : « présent / manquant / format ».
- `.env*` est ignoré par Git (sauf `.env.example`, sans valeurs). `client_secret*.json` aussi.
- Aucune clé secrète avec le préfixe `NEXT_PUBLIC_`.
- Avant chaque commit : relire `git status` et `git diff --staged`, chercher les secrets.
- Un secret commité par erreur : s'arrêter et prévenir. Il faut aussi remplacer la clé.

Variables (voir `.env.example`) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY` (serveur uniquement), `CRON_SECRET` (serveur uniquement).
Vercel : les deux premières en Config (Production, Preview), `SUPABASE_SECRET_KEY` en Secret
(Production, Preview), `CRON_SECRET` en Secret (Production). `vercel link` a créé `.env.local`
(jeton OIDC de Vercel seulement, ignoré par Git).

## Git

- Dépôt **public** : https://github.com/Cephcode/sujets_cpge. Jamais de documents de test, de
  photos ni de données personnelles (les e-mails des admins non plus) dans le dépôt.
- Un commit par petite étape vérifiée, messages en français avec préfixe `feat:`, `fix:`,
  `chore:`, `docs:`. Le projet doit démarrer à chaque commit.
- Pas de `git add .` sans avoir regardé. Lister les commits faits et ce qui n'est pas poussé.
- **Push** : Claude ne peut pas pousser (identifiants GitHub disponibles seulement dans le terminal
  VS Code du responsable du projet). Lui demander `git push origin main` à la fin de chaque étape.
- **Branches** : `main` = production (chaque push déploie https://sujets-cpge.vercel.app).
  Phase 2 : travailler sur `staging` (aperçus Vercel protégés), fusion dans `main` seulement avec
  l'accord du responsable du projet.

## Identifiants (aucun n'est secret)

| Service | Valeur |
|---|---|
| Supabase | projet `sujets_cpge`, ref `ukaizukiuzuhpkdcorlg`, région eu-west-1 (Irlande), offre gratuite |
| Vercel | équipe `cephcodes-projects`, projet `sujets-cpge`, https://sujets-cpge.vercel.app, fonctions en `dub1` |
| Google Cloud | projet `sujets-cpge`, client OAuth « Sujets CPGE Web », public Externe, **publié** |
| Contact public | sujets.cpge.bf@gmail.com (compte Gmail dédié, à transmettre à la remise) |

Supabase Auth : Site URL `https://sujets-cpge.vercel.app` ; Redirect URLs `http://localhost:3000/**`,
`https://sujets-cpge.vercel.app/**`, `https://sujets-cpge-*-cephcodes-projects.vercel.app/**`.
Google : origines `http://localhost:3000`, `https://sujets-cpge.vercel.app` ; redirection unique
`https://ukaizukiuzuhpkdcorlg.supabase.co/auth/v1/callback`. Accès demandés : openid, email,
profile seulement. **Ne jamais ajouter de logo ni d'accès sensible** dans Google (sinon validation
obligatoire, impossible sans domaine).

## Décisions

Techniques : Next.js 16 (TypeScript, App Router, Tailwind 4, ESLint, `src/`, alias `@/*`, npm,
`cacheComponents` activé). `@supabase/supabase-js` et `@supabase/ssr`. Vercel Hobby, pas de nom
de domaine. Supabase gratuit, nouvelles clés `sb_publishable_` / `sb_secret_`. Aucun e-mail envoyé
(confirmation de l'adresse désactivée, mot de passe 8 caractères minimum). Budget zéro.

Fonctionnement :
- Inscription : Google ou e-mail + mot de passe, puis profil élève obligatoire (CPGE, filière, nom, prénom,
  INE, charte ; le niveau découle de la filière). L'INE est privé : lisible par l'élève et les administrateurs seulement.
  Un INE ne sert qu'à un compte. Les rôles sont séparés du profil (un admin n'a pas besoin d'INE).
- Document visible dès l'envoi, revu par les modérateurs dans la semaine. Un modérateur couvre les
  quatre CPGE (ignorer la colonne « Périmètre » de la maquette).
- Fichiers dans le bucket **public** `documents` : PDF uniquement, **50 Mo** maximum, nom
  `<uuid>.pdf` (jamais de nom ni d'INE), `cacheControl: 3600`. Seul un utilisateur connecté envoie,
  seul l'auteur supprime (modérateurs/admins en phase 2), aucun remplacement.
- Retirer un document = supprimer ou déplacer le fichier, pas seulement le cacher. Le cache de
  l'offre gratuite peut servir un fichier supprimé jusqu'à environ 1 h (constaté).
- **Signalements** : 2 élèves différents → document masqué et fichier déplacé (par le serveur) dans
  un bucket privé `quarantaine` ; le modérateur restaure ou supprime. Profil complet requis,
  1 signalement par élève et par document, pas sur son propre document.
- **Compte supprimé** : ses documents et fichiers sont supprimés aussi.
- **Retirer un document (modérateur) = tout supprimer** (fiche et fichiers, décision du 27/12/2026) :
  aucune trace gardée, l'auteur voit simplement le document disparaître de Mon espace. Le statut
  `retire` existe en base mais n'est plus utilisé. Un élève ne peut pas remplacer le fichier d'un
  document publié (il le supprime et republie).
- **Modération** : `/moderation` (revue : valider / retirer), `/moderation/signalements` (masqués :
  restaurer = fichiers remis en place, même lien ; retirer), `/moderation/chapitres` (valider,
  renommer, fusionner). Un modérateur arrive sur `/moderation` à la connexion ; l'en-tête affiche
  « Modération » et le nombre d'éléments en attente.
- **Administration** (`/moderation/comptes`, administrateurs seulement) : recherche par nom, e-mail
  ou INE exact (INE affichés masqués), rôles, mot de passe temporaire (comptes e-mail seulement,
  montré une fois), correction d'INE, suppression de compte (fichiers puis compte ; ni soi-même,
  ni un administrateur sans retirer son rôle). L'élève peut changer lui-même son mot de passe
  dans « Modifier mon profil » (comptes e-mail, sans e-mail envoyé).
- **Filière obligatoire** à la publication (et dans le profil). EPO : MPSI, PCSI, BCPST 1 / MP, PC,
  BCPST 2. 2iE : MP2I / MPI. INSUP : MPSI, BCPST 1 / MP, BCPST 2. MENAPLN : MPSI / MP.
- **Chapitres** : pas de liste préétablie. Saisie avec suggestions (filtrage sur le téléphone,
  sans accents) ; l'élève crée un chapitre après « Vouliez-vous dire ? » ; les nouveaux chapitres
  sont « à vérifier » et les modérateurs peuvent les renommer ou les fusionner.
- **Compression dans le navigateur** avant l'envoi, dans un Web Worker, chargée seulement sur la
  page Publier : Canvas/OffscreenCanvas, `@jsquash/jpeg` (à garder seulement si le gain mesuré le
  justifie), `@cantoo/pdf-lib`, `pdfjs-dist`. Un PDF avec du texte n'est jamais transformé en
  images. On envoie toujours le plus léger. Aperçu et poids avant publication. Avertir au-delà de
  5 Mo. Word refusé : demander d'exporter en PDF. Fichiers de test dans `test-docs/` (ignoré).
- **Premiers administrateurs** : sujets.cpge.bf@gmail.com (permanent) et le compte Google personnel
  du responsable du projet (pendant le développement, à retirer à la remise). **Attribués le
  27/12/2026** par une requête ponctuelle (`supabase db query`), volontairement absente des
  migrations commitées. Ces comptes n'ont pas de profil élève : ils administrent mais ne publient pas.
- **Anti-mise en veille** : table `public.maintien` (RLS sans règle), route `/api/maintien`
  protégée par `CRON_SECRET`, Cron Job Vercel `0 6 * * *` (une fois par jour, dans l'heure).
  Contrôle : `dernier_passage` doit dater de moins de 24 h.

## Design

Photo de l'accueil : élèves aux « 72 heures des CPGE » (scène de 2iE), crédit « Inoova Studio ».
Ajoutée au dépôt public le 27/12/2026 avec l'accord du responsable du projet (photo d'une activité
du bureau, déjà publiée sur Facebook, accords obtenus). Versions WebP : `public/accueil/` (61 Ko et 141 Ko).

Animations (demandées le 27/12/2026, « le site est rigide ») : natives et GSAP combinées.
CSS natif pour le haut de l'accueil, le retour au toucher (`:active`) et les lignes grises
d'attente (`Chargement` / `Attente` dans `src/components/site/Chargement.tsx`). `<ViewTransition>`
de React : fondu entre rubriques (`src/app/template.tsx`) et arrivée du contenu des `<Suspense>`.
GSAP 3.15.1 + ScrollTrigger (licence gratuite) **seulement sur l'accueil**, chargé après
l'affichage (`AnimationsAccueil`, attributs `data-anim`), n'anime que ce qui est hors de l'écran.
Tout est coupé si le téléphone demande moins d'animations (`prefers-reduced-motion`).
Pas de crédit photo dans le pied de page (retiré à la demande du responsable du projet).

Maquette (lien public) : https://claude.ai/artifact/TiYssRR2a5n6HbyZYcuhdP (pas de dossier local).
Police Archivo. Couleurs : vert principal `#0E5A3A`, vert foncé `#0B3B2A`, vert moyen `#157A4B`,
menthe `#BFE3CB`, vert pâle `#E3F1E7`, jaune `#F4C44E`, texte `#12211B`. L'accueil et les écrans
téléphone montrent le style final ; Parcourir, Fiche, Publier, Mon espace et Modération (ordinateur)
ont la bonne structure mais doivent être alignés sur ce style. Les maquettes sont des références,
pas du code à copier.

## Commandes utiles

```bash
npm run dev                      # site local sur http://localhost:3000
npm run build && npm run lint
npm run verifier:supabase        # connexion à Supabase (n'affiche aucun secret)
npm run verifier:stockage        # tests du bucket documents (crée puis supprime ses données)
npm run controle:largeur -- http://localhost:3131   # aucune page ne déborde à 320/360/390/412 px (CAPTURES=dossier pour des captures)
supabase migration new <nom>     # nouvelle migration dans supabase/migrations/
supabase db push --linked --dry-run   # voir ce qui serait appliqué
supabase db push --linked        # appliquer (avec l'accord du responsable du projet ; pas de mot de passe demandé)
supabase migration list --linked
supabase db query --linked "select ..."   # lecture SQL (rôle temporaire de la CLI)
vercel ls sujets-cpge            # déploiements
vercel env ls                    # variables (valeurs masquées)
vercel crons ls / vercel crons run /api/maintien
```

Pages techniques en ligne : `/etat` (test Supabase), `/api/maintien` (cron, 401 sans secret).
Serveurs lancés pour des tests : les arrêter par leur PID, jamais avec un `pkill` large
(un autre projet Next.js tourne parfois sur ce PC).

## Limites des offres gratuites

Vérifié dans la documentation (27/12/2026) : Supabase 1 Go de fichiers, 500 Mo de base, 5 Go de
trafic par mois, 50 Mo par fichier, 2 projets gratuits actifs (déjà atteint : `Faso Immo` +
`sujets_cpge` ; une pause serait pénible), pas de Smart CDN ni de purge du cache, pas de
protection contre les mots de passe divulgués (HaveIBeenPwned, offre Pro : l'avertissement
`auth_leaked_password_protection` des advisors est donc attendu). Vercel Hobby :
usage personnel et non commercial, crons une fois par jour (précision : l'heure), crons en
production seulement ; les fonctions Vercel limitent la taille des requêtes, donc les fichiers
partent directement du navigateur vers Supabase Storage.
Non trouvé dans la documentation : quota de trafic servi par le cache, règle exacte de mise en
veille (7 jours).

## À faire avant la mise en service

- Faire valider la **charte d'utilisation** (`/charte`, projet rédigé le 27/12/2026) par le bureau des CPGE.

- Remplacer « Le codeur fou » par un vrai responsable des données (ou le bureau des CPGE) dans
  `/confidentialite`, et faire relire la page (loi burkinabè sur les données personnelles).
- Vérifier que le projet a droit à Vercel Hobby (usage non commercial).
- Retirer le rôle administrateur du compte personnel du responsable du projet ; transmettre sujets.cpge.bf.
- Supprimer ou protéger la page `/etat` si elle n'est plus utile.
- Surveiller : Vercel Cron Jobs annoncés comme remplacés par « Vercel Schedules » ; CLI Supabase
  installée en 2.117.0 (3.x disponible) ; anciennes clés Supabase abandonnées (on utilise déjà les
  nouvelles).
