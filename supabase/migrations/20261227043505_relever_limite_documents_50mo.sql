-- Limite par fichier du bucket "documents" relevée de 10 Mo à 50 Mo
-- (maximum de l'offre gratuite de Supabase), décision du 27/12/2026.
-- La compression dans le navigateur reste obligatoire avant l'envoi : cette
-- limite n'est qu'un plafond de sécurité pour les très longs documents.
update storage.buckets
set file_size_limit = 52428800  -- 50 Mo
where id = 'documents';
