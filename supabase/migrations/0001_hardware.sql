create table public.hardware_records (
  account uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  kind text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  device_id uuid not null,
  created_by uuid not null,
  version bigint generated always as identity,
  body jsonb not null,
  primary key (account,id),
  check (kind in ('category','product','customer','supplier','sale','quotation','held','purchase','return','purchase_return','movement','ledger','payment','expense','close','settings','audit','rate','cheque_event'))
);
create index hardware_version on public.hardware_records(account,version);
create index hardware_kind_date on public.hardware_records(account,kind,created_at);
create index hardware_code on public.hardware_records(account,(body->'data'->>'code'));
create index hardware_party on public.hardware_records(account,(body->'data'->>'party'));
create index hardware_product on public.hardware_records(account,(body->'data'->>'product'));
create table public.hardware_batches (
 account uuid not null references auth.users(id) on delete cascade,
 batch uuid not null,
 applied_at timestamptz not null default now(),
 primary key(account,batch)
);
create table public.hardware_backups (
 account uuid not null references auth.users(id) on delete cascade,
 day date not null,
 body jsonb not null,
 primary key(account,day)
);
alter table public.hardware_records enable row level security;
alter table public.hardware_batches enable row level security;
alter table public.hardware_backups enable row level security;
create policy hardware_read on public.hardware_records for select to authenticated using (account=auth.uid() and auth.jwt()->'app_metadata'->>'hardware_role'='owner');
create policy hardware_backup_read on public.hardware_backups for select to authenticated using (account=auth.uid() and auth.jwt()->'app_metadata'->>'hardware_role'='owner');
revoke all on public.hardware_records,public.hardware_batches,public.hardware_backups from anon,authenticated;
grant select on public.hardware_records,public.hardware_backups to authenticated;

create function public.hardware_push(p_batch uuid,p_rows jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 a uuid := auth.uid();
 r jsonb;
begin
 if a is null or auth.jwt()->'app_metadata'->>'hardware_role' is distinct from 'owner' then raise exception 'Owner access required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text,0));
 insert into public.hardware_batches(account,batch) values(a,p_batch) on conflict do nothing;
 if not found then return; end if;
 for r in select value from jsonb_array_elements(p_rows)
 loop
  if (r->>'created_by')::uuid <> a then raise exception 'Invalid actor'; end if;
  if r->>'kind' not in ('movement','ledger','payment','return','purchase_return','audit','cheque_event') or r->>'deleted_at' is null or (r->>'demo')::boolean then
   insert into public.hardware_records(account,id,kind,created_at,updated_at,deleted_at,device_id,created_by,body)
    values(a,(r->>'id')::uuid,r->>'kind',(r->>'created_at')::timestamptz,(r->>'updated_at')::timestamptz,(r->>'deleted_at')::timestamptz,(r->>'device_id')::uuid,a,r)
   on conflict(account,id) do update set updated_at=excluded.updated_at,deleted_at=excluded.deleted_at,device_id=excluded.device_id,body=excluded.body,version=default
   where hardware_records.kind=excluded.kind
    and (excluded.updated_at,excluded.device_id) > (hardware_records.updated_at,hardware_records.device_id)
    and (hardware_records.kind not in ('movement','ledger','payment','return','purchase_return','audit','cheque_event') or (hardware_records.body->>'demo')::boolean);
  end if;
 end loop;
end $$;

create function public.hardware_pull(p_after bigint) returns table(version text, record jsonb)
language sql security invoker set search_path='' as $$
 select r.version::text,r.body from public.hardware_records r
 where r.account=auth.uid() and r.version>p_after
 order by r.version limit 1000
$$;

create function public.hardware_snapshot() returns void
language plpgsql security definer set search_path='' as $$
declare a uuid := auth.uid();
begin
 if a is null or auth.jwt()->'app_metadata'->>'hardware_role' is distinct from 'owner' then raise exception 'Owner access required'; end if;
 insert into public.hardware_backups(account,day,body)
 select a,(now() at time zone 'Asia/Karachi')::date,coalesce(jsonb_agg(body),'[]'::jsonb)
 from public.hardware_records where account=a
 on conflict do nothing;
end $$;
revoke execute on function public.hardware_push(uuid,jsonb), public.hardware_pull(bigint), public.hardware_snapshot() from public,anon;
grant execute on function public.hardware_push(uuid,jsonb), public.hardware_pull(bigint), public.hardware_snapshot() to authenticated;
