-- Apply once to a dedicated Supabase project. Never publish account records.
create schema streaklove;
revoke all on schema streaklove from public, anon, authenticated;
create table streaklove.app (
  singleton boolean primary key default true check(singleton),
  revision bigint not null default 0,
  body jsonb not null default '{}'
);
insert into streaklove.app default values;
create table streaklove.accounts (
  id text primary key check(id ~ '^[0-9a-f]{32}$'),
  position int not null, body jsonb not null
);
create unique index sl_handle on streaklove.accounts ((body->>'handle'));
create table streaklove.couples (
  id text primary key check(id ~ '^[0-9a-f]{32}$'),
  position int not null, body jsonb not null
);
alter table streaklove.app enable row level security;
alter table streaklove.accounts enable row level security;
alter table streaklove.couples enable row level security;
revoke all on all tables in schema streaklove from public, anon, authenticated;
grant usage on schema streaklove to service_role;
grant select, update on streaklove.app to service_role;
grant select, insert, update, delete on streaklove.accounts, streaklove.couples to service_role;

-- One MVCC snapshot. Ordinary reads only need the owner's couple. A presence
-- check never downloads the message history, calendar, photos or private keys.
create function public.sl_read(session_hash text default null, presence_only boolean default false)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with viewer as (
    select a.id from streaklove.accounts a
    where session_hash is not null
      and a.body->'sessions' @> jsonb_build_array(jsonb_build_object('hash',session_hash))
    limit 1
  ), pairs as (
    select p.* from streaklove.couples p
    where session_hash is null or (p.body->'members') ? (select id from viewer)
  ), users_in_scope as (
    select a.* from streaklove.accounts a where session_hash is null
      or a.id = (select id from viewer)
      or exists(select from pairs p where (p.body->'members') ? a.id)
  )
  select jsonb_build_object(
    'version', s.revision,
    'db', (case when presence_only then '{}'::jsonb else s.body end) ||
    jsonb_build_object(
      'users', coalesce((select jsonb_agg(case when presence_only
        then jsonb_build_object('id',id,'sessions',body->'sessions')
        else body end order by position) from users_in_scope),'[]'::jsonb),
      'pairs', coalesce((select jsonb_agg(case when presence_only
        then jsonb_build_object('id',id,'members',body->'members')
        else body end order by position) from pairs),'[]'::jsonb)
    )
  ) from streaklove.app s where singleton
$$;

-- Only the importer can submit revision zero. Every edit compares revisions
-- under the same row lock, including the media access and cleanup decisions.
create function public.sl_commit(expected_revision bigint, snapshot jsonb, wake_topic text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_typeof(snapshot->'users') is distinct from 'array'
    or jsonb_typeof(snapshot->'pairs') is distinct from 'array'
    or coalesce(snapshot#>>'{keys,privateKey}','') = ''
    or coalesce(snapshot#>>'{keys,publicKey}','') = ''
    or (expected_revision = 0 and jsonb_array_length(snapshot->'users') = 0)
  then raise exception 'invalid StreakLove snapshot'; end if;

  update streaklove.app set revision = revision + 1, body = snapshot - 'users' - 'pairs'
    where singleton and revision = expected_revision;
  if not found then return false; end if;
  delete from streaklove.couples p where not exists (
    select from jsonb_array_elements(snapshot->'pairs') t where t->>'id'=p.id
  );
  delete from streaklove.accounts a where not exists (
    select from jsonb_array_elements(snapshot->'users') t where t->>'id'=a.id
  );
  insert into streaklove.accounts as a(id, position, body)
    select item->>'id', n, item from jsonb_array_elements(snapshot->'users') with ordinality t(item,n)
    on conflict (id) do update set position=excluded.position, body=excluded.body
    where a.position<>excluded.position or a.body<>excluded.body;
  insert into streaklove.couples as p(id, position, body)
    select item->>'id', n, item from jsonb_array_elements(snapshot->'pairs') with ordinality t(item,n)
    on conflict (id) do update set position=excluded.position, body=excluded.body
    where p.position<>excluded.position or p.body<>excluded.body;
  -- Broadcast only an empty refresh hint. No id, name, key or message travels on Realtime.
  if wake_topic ~ '^sl_[0-9a-f]{64}$' then
    begin
      perform realtime.send('{}'::jsonb, 'refresh', wake_topic, false);
    exception when others then
      raise warning 'StreakLove Realtime unavailable, clients will resync';
    end;
  end if;
  return true;
end $$;

revoke all on function public.sl_read(text,boolean) from public, anon, authenticated;
revoke all on function public.sl_commit(bigint,jsonb,text) from public, anon, authenticated;
grant execute on function public.sl_read(text,boolean) to service_role;
grant execute on function public.sl_commit(bigint,jsonb,text) to service_role;

-- No client Storage policies. All downloads pass through the app authorization checks.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('streaklove-sealed','streaklove-sealed',false,3200000,array['application/octet-stream']);
