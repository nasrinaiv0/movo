-- Disposable PostgreSQL only; minimal synthetic storage schema, NOT Supabase Storage API.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema storage;
create table storage.buckets(id text primary key,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text not null,name text not null,primary key(bucket_id,name));
insert into storage.buckets values('movo-release-branding',false,2500000,array['image/png']);
insert into storage.objects values('movo-release-branding','approved/fixture.png'),('another-bucket','other.png');
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated,service_role;
grant select,insert,update,delete on storage.objects to anon,authenticated,service_role;
-- Simulate preexisting overbroad permissive policy, which the restrictive policy must fence.
create policy existing_broad on storage.objects for all to anon,authenticated using(true) with check(true);
