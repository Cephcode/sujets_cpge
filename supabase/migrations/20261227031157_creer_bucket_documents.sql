-- Bucket public "documents" : sujets, exercices et corrigés, en PDF uniquement.
--
-- "Public" ne concerne que la lecture par le lien du fichier. L'envoi, la
-- suppression, le listage et le remplacement restent soumis aux règles RLS
-- ci-dessous. Sans règle, l'opération est refusée.
--
-- Les droits des modérateurs et des administrateurs seront ajoutés en phase 2,
-- quand les tables de profils et de rôles existeront.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  true,
  10485760,                -- 10 Mo maximum par fichier
  array['application/pdf'] -- PDF uniquement
);

-- Envoi : uniquement un utilisateur connecté, à la racine du bucket, avec un
-- nom aléatoire de la forme <uuid>.pdf (jamais de nom ni d'INE dans le chemin).
create policy "documents : envoi par un utilisateur connecté"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'documents'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'
);

-- Lecture via l'API (nécessaire à la suppression) : seulement ses propres
-- fichiers. La lecture publique par le lien ne passe pas par cette règle.
create policy "documents : l'auteur voit ses fichiers"
on storage.objects for select
to authenticated
using (
  bucket_id = 'documents'
  and owner_id = (select auth.uid()::text)
);

-- Suppression : seulement par l'auteur du fichier.
create policy "documents : l'auteur supprime ses fichiers"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'documents'
  and owner_id = (select auth.uid()::text)
);

-- Aucune règle UPDATE : un fichier envoyé ne peut pas être remplacé ni déplacé.
