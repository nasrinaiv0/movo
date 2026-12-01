begin;
-- Required by SECURITY INVOKER owner RPCs; excludes credentials and metadata.
grant select (id, email_confirmed_at, phone_confirmed_at, created_at, last_sign_in_at) on auth.users to service_role;
commit;