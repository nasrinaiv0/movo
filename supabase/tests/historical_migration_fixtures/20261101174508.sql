CREATE POLICY "Authenticated users can read premium card styles"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'premium-stickers');