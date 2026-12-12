begin;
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

revoke all on function public.list_registered_users() from public, anon;
grant execute on function public.list_registered_users() to authenticated;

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

revoke all on function public.check_registered_recipient(text) from public, anon;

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

alter table public.letters
  add column if not exists card_id text,
  add column if not exists opened_at timestamptz,
  add column if not exists reply_to text,
  add column if not exists subject text,
  add column if not exists body text,
  add column if not exists to_name text,
  add column if not exists from_name text,
  add column if not exists sender_email text,
  add column if not exists recipient_email text,
  add column if not exists recipient_id uuid,
  add column if not exists photos jsonb default '[]'::jsonb,
  add column if not exists favorite boolean default false,
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();
-- В ранних установках поле created_at могло не иметь значения по умолчанию.
alter table public.letters alter column created_at set default now();
alter table public.letters alter column photos set default '[]'::jsonb;
alter table public.letters alter column favorite set default false;
create index if not exists lovemail_sender on public.letters(user_id,created_at desc);
create index if not exists lovemail_receiver on public.letters(recipient_id,created_at desc);

-- Каталог доступен только вошедшим участникам проекта.
create or replace function public.lovemail_users()
returns table(id uuid,email text,display_name text)
language sql stable security definer set search_path = '' as $$
  select u.id, lower(u.email)::text, coalesce(u.raw_user_meta_data->>'display_name','')
  from auth.users u where auth.uid() is not null and u.email is not null
    and u.deleted_at is null and u.email_confirmed_at is not null
  order by lower(u.email)
$$;
create or replace function public.lovemail_recipient(target_email text)
returns table(user_id uuid,email text,display_name text)
language sql stable security definer set search_path = '' as $$
  select u.id,u.email,u.display_name from public.lovemail_users() u
  where u.email=lower(trim(target_email)) limit 1
$$;
revoke all on function public.lovemail_users(),public.lovemail_recipient(text) from public,anon;
grant execute on function public.lovemail_users(),public.lovemail_recipient(text) to authenticated;

create or replace function public.lovemail_addresses()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Preserve the existing foreign key action on account deletion.
  if tg_op='UPDATE' and pg_trigger_depth()>1 and new.recipient_id is null
    and old.recipient_id is not null then return new; end if;
  if auth.uid() is distinct from new.user_id or auth.uid() is null then
    raise exception 'Неверный автор';
  end if;
  select lower(u.email) into new.sender_email from auth.users u where u.id=new.user_id;
  if not exists (select 1 from auth.users u where u.id=new.recipient_id
    and lower(u.email)=lower(new.recipient_email) and u.deleted_at is null
    and u.email_confirmed_at is not null) then
    raise exception 'Адрес получателя не найден';
  end if;
  -- Ответ может адресоваться только второму участнику исходного письма.
  if new.reply_to is not null and
     (tg_op='INSERT' or new.reply_to is distinct from old.reply_to or new.recipient_id is distinct from old.recipient_id)
     and not exists (
       select from public.letters p where p.id::text = new.reply_to and p.id::text <> new.id::text
         and ((p.user_id=new.recipient_id and p.recipient_id=new.user_id)
           or (p.user_id=new.user_id and p.recipient_id=new.recipient_id))
     ) then
    raise exception 'Исходное письмо удалено или изменился адресат. Создайте новое письмо.';
  end if;
  new.updated_at := now();
  new.opened_at := null;
  new.from_name := new.sender_email;
  new.to_name := new.recipient_email;
  return new;
end $$;
drop trigger if exists lovemail_addresses on public.letters;
create trigger lovemail_addresses before insert or update of user_id,sender_email,recipient_id,recipient_email,from_name,to_name,body,subject,photos,card_id,reply_to
on public.letters for each row execute function public.lovemail_addresses();

alter table public.letters enable row level security;
revoke all on public.letters from public,anon,authenticated;
grant select(id) on public.letters to anon;
grant select,delete on public.letters to authenticated;
grant insert (id,user_id,sender_email,recipient_email,recipient_id,from_name,to_name,subject,body,photos,card_id,reply_to,favorite,created_at,updated_at)
  on public.letters to authenticated;
grant update (user_id,sender_email,recipient_email,recipient_id,from_name,to_name,subject,body,photos,card_id,favorite,updated_at)
  on public.letters to authenticated;

-- Только адресат может отметить письмо прочитанным. Повторное открытие сохраняет дату.
create or replace function public.lovemail_open(letter_id text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare stamp timestamptz;
begin
  update public.letters l set opened_at=now()
    where l.id::text=letter_id and l.recipient_id=auth.uid() and l.opened_at is null
    returning l.opened_at into stamp;
  if stamp is null then
    select l.opened_at into stamp from public.letters l
      where l.id::text=letter_id and l.recipient_id=auth.uid();
  end if;
  return stamp;
end $$;
revoke all on function public.lovemail_open(text) from public,anon;
grant execute on function public.lovemail_open(text) to authenticated;
-- Ограничения действуют и при наличии старых разрешающих политик.
drop policy if exists lm_access on public.letters;
drop policy if exists lm_read on public.letters;
drop policy if exists lm_insert on public.letters;
drop policy if exists lm_update on public.letters;
drop policy if exists lm_delete on public.letters;
create policy lm_access on public.letters for all to authenticated
  using (true) with check (true);
create policy lm_read on public.letters as restrictive for select to public
  using (auth.uid()=user_id or auth.uid()=recipient_id);
create policy lm_insert on public.letters as restrictive for insert to public
  with check (auth.uid()=user_id);
create policy lm_update on public.letters as restrictive for update to public
  using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy lm_delete on public.letters as restrictive for delete to public
  using (auth.uid()=user_id);
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime')
    and not exists(select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='letters') then
    alter publication supabase_realtime add table public.letters;
  end if;
end $$;
notify pgrst,'reload schema';
commit;
