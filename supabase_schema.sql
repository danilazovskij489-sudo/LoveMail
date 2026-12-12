create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (auth.uid() = id);

drop policy if exists "profiles_upsert_own" on public.profiles;
create policy "profiles_upsert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, updated_at)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    now()
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(nullif(excluded.display_name, ''), public.profiles.display_name),
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

insert into public.profiles (id, email, display_name, updated_at)
select id, lower(coalesce(email, '')), coalesce(raw_user_meta_data ->> 'display_name', ''), now()
from auth.users
where coalesce(email, '') <> ''
on conflict (id) do update
  set email = excluded.email,
      display_name = coalesce(nullif(excluded.display_name, ''), public.profiles.display_name),
      updated_at = now();

create or replace function public.list_registered_users()
returns table(id uuid, email text, display_name text)
language sql
security definer
set search_path = public, auth
as $$
  select u.id,
       lower(u.email),
       coalesce(nullif(p.display_name, ''), u.raw_user_meta_data ->> 'display_name', '')
  from auth.users u
  left join public.profiles p on p.id = u.id
  where auth.uid() is not null
    and coalesce(u.email, '') <> ''
    and u.email_confirmed_at is not null
  order by lower(u.email);
$$;

create or replace function public.lovemail_users()
returns table(id uuid, email text, display_name text)
language sql
security definer
set search_path = public, auth
as $$
  select u.id,
         lower(u.email),
         coalesce(nullif(p.display_name, ''), u.raw_user_meta_data ->> 'display_name', '')
  from auth.users u
  left join public.profiles p on p.id = u.id
  where auth.uid() is not null
    and coalesce(u.email, '') <> ''
    and u.email_confirmed_at is not null
  order by lower(u.email);
$$;

revoke all on function public.list_registered_users() from public, anon;
revoke all on function public.lovemail_users() from public, anon;
grant execute on function public.list_registered_users() to authenticated;
grant execute on function public.lovemail_users() to authenticated;

create or replace function public.check_registered_recipient(target_email text)
returns table(user_id uuid, email text, display_name text)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  norm_email text := lower(trim(coalesce(target_email, '')));
begin
  if norm_email = '' or auth.uid() is null then
    return;
  end if;

  return query
  select p.id, lower(p.email), coalesce(p.display_name, '')
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.email) = norm_email
    and u.email_confirmed_at is not null
  limit 1;

  if not found then
    return query
    select u.id, lower(u.email), coalesce(u.raw_user_meta_data ->> 'display_name', '')
    from auth.users u
    where lower(u.email) = norm_email
      and u.email_confirmed_at is not null
    limit 1;
  end if;
end;
$$;

grant execute on function public.check_registered_recipient(text) to authenticated;

create or replace function public.lovemail_recipient(target_email text)
returns table(user_id uuid, email text, display_name text)
language sql
security definer
set search_path = public, auth
as $$
  select u.id,
         lower(u.email),
         coalesce(nullif(p.display_name, ''), u.raw_user_meta_data ->> 'display_name', '')
  from auth.users u
  left join public.profiles p on p.id = u.id
  where auth.uid() is not null
    and u.email_confirmed_at is not null
    and lower(u.email) = lower(trim(coalesce(target_email, '')))
  limit 1;
$$;

revoke all on function public.check_registered_recipient(text) from public, anon;
revoke all on function public.lovemail_recipient(text) from public, anon;
grant execute on function public.lovemail_recipient(text) to authenticated;

create table if not exists public.letters (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_email text not null default '',
  recipient_email text not null default '',
  recipient_id uuid references auth.users(id) on delete set null,
  subject text not null default 'Письмо тебе',
  to_name text not null default '',
  from_name text not null default '',
  body text not null default '',
  photos jsonb not null default '[]'::jsonb,
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.letters add column if not exists sender_email text not null default '';
alter table public.letters add column if not exists recipient_email text not null default '';
alter table public.letters add column if not exists recipient_id uuid;
alter table public.letters add column if not exists to_name text not null default '';
alter table public.letters add column if not exists from_name text not null default '';
alter table public.letters add column if not exists body text not null default '';
alter table public.letters add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.letters add column if not exists favorite boolean not null default false;
alter table public.letters add column if not exists created_at timestamptz not null default now();
alter table public.letters add column if not exists updated_at timestamptz not null default now();

alter table public.letters enable row level security;

drop policy if exists "letters_select_participants" on public.letters;
create policy "letters_select_participants" on public.letters
  for select to authenticated using (
    auth.uid() = user_id
    or auth.uid() = recipient_id
  );

drop policy if exists "letters_insert_own" on public.letters;
create policy "letters_insert_own" on public.letters
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "letters_update_own" on public.letters;
create policy "letters_update_own" on public.letters
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "letters_delete_own" on public.letters;
create policy "letters_delete_own" on public.letters
  for delete to authenticated using (auth.uid() = user_id);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'letters'
     ) then
    alter publication supabase_realtime add table public.letters;
  end if;
end;
$$;

notify pgrst, 'reload schema';
