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
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles_upsert_own" on public.profiles;
create policy "profiles_upsert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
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
    (select auth.uid()) = user_id
    or (select auth.uid()) = recipient_id
  );

drop policy if exists "letters_insert_own" on public.letters;
create policy "letters_insert_own" on public.letters
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "letters_update_own" on public.letters;
create policy "letters_update_own" on public.letters
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "letters_delete_own" on public.letters;
create policy "letters_delete_own" on public.letters
  for delete to authenticated using ((select auth.uid()) = user_id);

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
create policy lm_read on public.letters as restrictive for select to public
  using ((select auth.uid())=user_id or (select auth.uid())=recipient_id);
create policy lm_insert on public.letters as restrictive for insert to public
  with check ((select auth.uid())=user_id);
create policy lm_update on public.letters as restrictive for update to public
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy lm_delete on public.letters as restrictive for delete to public
  using ((select auth.uid())=user_id);
do $$
begin
  if exists(select from pg_publication where pubname='supabase_realtime')
    and not exists(select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='letters') then
    alter publication supabase_realtime add table public.letters;
  end if;
end $$;
create schema if not exists lovemail_private;
revoke all on schema lovemail_private from public, anon, authenticated;

-- Ограничиваем каталог участниками текущих переписок. Новый адрес вводят полностью.
create or replace function public.lovemail_users()
returns table(id uuid,email text,display_name text)
language sql stable security definer set search_path = '' as $$
  with contacts as (
    select (select auth.uid()) as id
    union select recipient_id from public.letters where user_id=(select auth.uid())
    union select user_id from public.letters where recipient_id=(select auth.uid())
  )
  select u.id, lower(u.email)::text, left(coalesce(u.raw_user_meta_data->>'display_name',''),60)
  from auth.users u join contacts c on c.id=u.id
  where u.email is not null and u.deleted_at is null and u.email_confirmed_at is not null
  order by lower(u.email)
$$;
create or replace function public.lovemail_recipient(target_email text)
returns table(user_id uuid,email text,display_name text)
language sql stable security definer set search_path = '' as $$
  select u.id,lower(u.email)::text,left(coalesce(u.raw_user_meta_data->>'display_name',''),60)
  from auth.users u where (select auth.uid()) is not null and u.deleted_at is null
    and u.email_confirmed_at is not null and lower(u.email)=lower(trim(target_email)) limit 1
$$;
create or replace function public.list_registered_users()
returns table(id uuid,email text,display_name text)
language sql stable security invoker set search_path = '' as $$
  select * from public.lovemail_users()
$$;
create or replace function public.check_registered_recipient(target_email text)
returns table(user_id uuid,email text,display_name text)
language sql stable security invoker set search_path = '' as $$
  select * from public.lovemail_recipient(target_email)
$$;
revoke all on function public.lovemail_users(),public.lovemail_recipient(text),
 public.list_registered_users(),public.check_registered_recipient(text) from public,anon;
grant execute on function public.lovemail_users(),public.lovemail_recipient(text),
 public.list_registered_users(),public.check_registered_recipient(text) to authenticated;
revoke all on function public.handle_new_user_profile(),public.lovemail_addresses() from public,anon,authenticated;

drop policy if exists letters_insert_sender on public.letters;
drop policy if exists letters_update_sender on public.letters;
drop policy if exists letters_delete_sender on public.letters;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_select_own on public.profiles;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('lovemail-photos','lovemail-photos',false,5242880,array['image/jpeg','image/webp','image/png','image/gif'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- Принадлежность проверяем по папке отправителя и точному пути в письме.
create or replace function lovemail_private.photo_access(filename text)
returns boolean language sql stable security invoker set search_path='' as $$
  select (select auth.uid())::text=split_part(filename,'/',1)
  or exists(select from public.letters l
    where l.recipient_id=(select auth.uid())
    and l.user_id::text=split_part(filename,'/',1)
    and l.photos @> jsonb_build_array(jsonb_build_object('path',filename)))
$$;
revoke all on function lovemail_private.photo_access(text) from public;
grant execute on function lovemail_private.photo_access(text) to authenticated;
drop policy if exists lovemail_photos_upload_own on storage.objects;
drop policy if exists lovemail_photos_update_own on storage.objects;
drop policy if exists lovemail_photos_delete_own on storage.objects;
drop policy if exists lm_photo_view on storage.objects;
drop policy if exists lm_photo_limit on storage.objects;
create policy lm_photo_view on storage.objects for select to authenticated
  using(bucket_id='lovemail-photos' and lovemail_private.photo_access(name));
create policy lm_photo_limit on storage.objects as restrictive for select to authenticated
  using(bucket_id<>'lovemail-photos' or lovemail_private.photo_access(name));
create policy lovemail_photos_upload_own on storage.objects for insert to authenticated
  with check(bucket_id='lovemail-photos' and split_part(name,'/',1)=(select auth.uid())::text);
create policy lovemail_photos_delete_own on storage.objects for delete to authenticated
  using(bucket_id='lovemail-photos' and split_part(name,'/',1)=(select auth.uid())::text);
-- Локальные черновики. На сервере хранится только случайный ключ владельца.
create table if not exists lovemail_private.draft_keys (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  material bytea not null check(octet_length(material)=32)
);
alter table lovemail_private.draft_keys enable row level security;
revoke all on lovemail_private.draft_keys from public,anon,authenticated;

create or replace function public.lm_my_draft_key(expected uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  result text;
begin
  if account is null or expected is distinct from account then raise exception 'Требуется вход'; end if;
  insert into lovemail_private.draft_keys(owner_id,material)
    values (account,sha256(uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())))
    on conflict(owner_id) do nothing;
  select encode(material,'base64') into result
    from lovemail_private.draft_keys where owner_id=account;
  return result;
end $$;
revoke all on function public.lm_my_draft_key(uuid) from public,anon;
grant execute on function public.lm_my_draft_key(uuid) to authenticated;

-- Отдельное хранилище для зашифрованных фото. К файлу добавляются IV и тег AES-GCM.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('lovemail-sealed','lovemail-sealed',false,5242908,array['application/octet-stream'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists lm_sealed_read on storage.objects;
drop policy if exists lm_sealed_limit on storage.objects;
drop policy if exists lm_sealed_add on storage.objects;
drop policy if exists lm_sealed_delete on storage.objects;
create policy lm_sealed_read on storage.objects for select to authenticated
  using(bucket_id='lovemail-sealed' and lovemail_private.photo_access(name));
create policy lm_sealed_limit on storage.objects as restrictive for select to authenticated
  using(bucket_id<>'lovemail-sealed' or lovemail_private.photo_access(name));
create policy lm_sealed_add on storage.objects for insert to authenticated
  with check(bucket_id='lovemail-sealed' and split_part(name,'/',1)=(select auth.uid())::text);
create policy lm_sealed_delete on storage.objects for delete to authenticated
  using(bucket_id='lovemail-sealed' and split_part(name,'/',1)=(select auth.uid())::text);

-- Нельзя переадресовать уже доставленное письмо при изменении.
create or replace function lovemail_private.keep_participants()
returns trigger language plpgsql set search_path='' as $$
begin
  if pg_trigger_depth()>1 and new.recipient_id is null then return new; end if;
  if old.user_id is distinct from new.user_id or
    (old.recipient_id is not null and old.recipient_id is distinct from new.recipient_id) then
    raise exception 'Создайте новое письмо для другого получателя.';
  end if;
  if old.subject='Письмо с паролем' and old.body like 'LM1.%' then
    raise exception 'Письмо с паролем нельзя изменить. Создайте новое.';
  end if;
  return new;
end $$;
revoke all on function lovemail_private.keep_participants() from public,anon,authenticated;
drop trigger if exists lm_keep_participants on public.letters;
create trigger lm_keep_participants before update of user_id,sender_email,recipient_id,recipient_email,from_name,to_name,subject,body,photos,card_id,reply_to
on public.letters for each row execute function lovemail_private.keep_participants();
notify pgrst,'reload schema';
commit;
