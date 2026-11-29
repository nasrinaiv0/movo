set local role anon;
do $$ begin
  if (select count(*) from storage.objects)<>1 then raise exception 'anon read fence failed'; end if;
  begin
    insert into storage.objects values('movo-release-branding','anon.png');
    raise exception 'anon insert accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$ declare n integer; begin
  if (select count(*) from storage.objects where bucket_id='movo-release-branding')<>0 then raise exception 'auth read fence failed'; end if;
  update storage.objects set name='tampered.png' where bucket_id='movo-release-branding';
  get diagnostics n=row_count; if n<>0 then raise exception 'auth update accepted';end if;
  delete from storage.objects where bucket_id='movo-release-branding';
  get diagnostics n=row_count;if n<>0 then raise exception 'auth delete accepted';end if;
  begin
    update storage.objects set bucket_id='movo-release-branding' where bucket_id='another-bucket';
    raise exception 'auth cross bucket move accepted';
  exception when insufficient_privilege then null;end;
  begin
    insert into storage.objects values('movo-release-branding','auth.png');
    raise exception 'auth insert accepted';
  exception when insufficient_privilege then null;end;
  insert into storage.objects values('another-bucket','allowed.png');
end $$;
reset role;
set local role service_role;
do $$ begin
  if (select count(*) from storage.objects where bucket_id='movo-release-branding')<>1 then raise exception 'service role read failed';end if;
  insert into storage.objects values('movo-release-branding','drafts/fixture.png');
end $$;
reset role;
rollback;
