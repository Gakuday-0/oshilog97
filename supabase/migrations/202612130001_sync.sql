-- 画像を含むスナップショットは非公開。世代の切替時に直前の版を検査する。
insert into storage.buckets(id,name,public) values('oshi-private','oshi-private',false);
create policy own_backups on storage.objects for all to authenticated
using (bucket_id='oshi-private' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='oshi-private' and (storage.foldername(name))[1]=auth.uid()::text);

create table public.sync_heads(
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 version uuid not null, saved_at timestamptz not null default now()
);
alter table public.sync_heads enable row level security;
create policy own_head on public.sync_heads for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update on public.sync_heads to authenticated;

create table public.devices(
 token text primary key, user_id uuid default auth.uid() not null references auth.users on delete cascade,
 platform text not null check(platform in ('ios','android')), news boolean not null, feature boolean not null,
 targets text[] not null
);
alter table public.devices enable row level security;
create policy own_device on public.devices for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update,delete on public.devices to authenticated;

create table public.listing_requests(
 id uuid primary key default gen_random_uuid(),user_id uuid default auth.uid() not null references auth.users on delete cascade,
 submitted_at timestamptz default now(), details text not null check(length(details) between 1 and 5000), permission boolean not null check(permission)
);
alter table public.listing_requests enable row level security;
create policy submit_listing on public.listing_requests for insert to authenticated with check(user_id=auth.uid());
grant insert on public.listing_requests to authenticated;
create table public.catalog(id boolean primary key default true check(id), payload jsonb not null, published_at timestamptz default now());
alter table public.catalog enable row level security;
create policy read_catalog on public.catalog for select using(true);
grant select on public.catalog to anon,authenticated;

create function public.delete_my_account() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or exists(select 1 from storage.objects where bucket_id='oshi-private' and (storage.foldername(name))[1]=auth.uid()::text) then
   raise exception 'Remove backups first';
 end if;
 delete from auth.users where id=auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public,anon;
grant execute on function public.delete_my_account() to authenticated;
