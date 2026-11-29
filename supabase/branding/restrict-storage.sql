-- Apply only after separately authorized private bucket creation via Storage API.
-- This deliberately does not create or modify the bucket itself or any other policy.
do $$ begin
  if not exists(select 1 from storage.buckets where id='movo-release-branding' and public is false and file_size_limit=2500000 and allowed_mime_types=array['image/png']::text[]) then
    raise exception 'branding_bucket_missing_or_invalid';
  end if;
end $$;
alter table storage.objects enable row level security;
drop policy if exists movo_branding_client_deny on storage.objects;
create policy movo_branding_client_deny on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id <> 'movo-release-branding')
  with check (bucket_id <> 'movo-release-branding');
