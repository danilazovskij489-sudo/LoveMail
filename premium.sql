-- Выполнить один раз ПОСЛЕ supabase_schema.sql. Без ключей магазина.
begin;
create schema if not exists lovemail_private;
revoke all on schema lovemail_private from public, anon, authenticated;
create table if not exists public.lm_orders (
 id uuid primary key default gen_random_uuid(),
 buyer uuid not null references auth.users(id) on delete cascade,
 card text not null check (card in ('gold-cats','gold-rose','gold-polar','gold-sails','gold-sakura')),
 price numeric(8,2) not null default 99.00 check (price=99.00),
 mode text not null check(mode in ('test','live')),
 return_url text not null,
 provider_id text unique,
 check (status <> 'paid' or (mode='live' and provider_id is not null)),
 status text not null default 'pending' check(status in ('pending','paid','canceled','refunded','tested')),
 created_at timestamptz not null default now()
);
create unique index if not exists lm_one_order on public.lm_orders(buyer,card,mode)
 where status in ('pending','paid');
alter table public.lm_orders enable row level security;
revoke all on public.lm_orders from public,anon,authenticated;
grant select,insert,update on public.lm_orders to service_role;

create or replace function public.lm_my_cards() returns setof text
 language sql stable security definer set search_path='' as $$
 select card from public.lm_orders where buyer=auth.uid() and status='paid'
$$;
revoke all on function public.lm_my_cards() from public,anon;
grant execute on function public.lm_my_cards() to authenticated;

-- Ограничение действует и при отправке через REST или прежний клиент.
create or replace function lovemail_private.lm_paid_delivery() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and pg_trigger_depth()>1 and new.recipient_id is null then return new; end if;
 if new.card_id like 'gold-%' and not exists(
   select from public.lm_orders where buyer=new.user_id and card=new.card_id and status='paid'
 ) then raise exception 'Сначала купите эту открытку.'; end if;
 if jsonb_path_exists(new.photos,'$[*] ? (@.type == "lovemail-v1" && @.card_id like_regex "^gold-")')
 then raise exception 'Для платных открыток нужна новая версия приложения.'; end if;
 return new;
end $$;
revoke all on function lovemail_private.lm_paid_delivery() from public, anon, authenticated;
drop trigger if exists lm_check_card on public.letters;
create trigger lm_check_card before insert or update of user_id,recipient_id,card_id,photos,body,subject
 on public.letters for each row execute function lovemail_private.lm_paid_delivery();

insert into storage.buckets(id,name,public) values('lovemail-4k','lovemail-4k',false)
on conflict(id) do update set public=false;

create or replace function lovemail_private.lm_view_art(filename text) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(
 select from public.lm_orders o where o.status='paid' and filename=o.card||'.webp'
 and (o.buyer=auth.uid() or exists(
 select from public.letters l where l.user_id=o.buyer and l.recipient_id=auth.uid() and l.card_id=o.card)))
$$;
revoke all on function lovemail_private.lm_view_art(text) from public;
grant execute on function lovemail_private.lm_view_art(text) to authenticated,anon;
drop policy if exists lm_art_only on storage.objects;
drop policy if exists lm_art_view on storage.objects;
create policy lm_art_only on storage.objects as restrictive for select to public
 using(bucket_id<>'lovemail-4k' or lovemail_private.lm_view_art(name));
create policy lm_art_view on storage.objects for select to authenticated
 using(bucket_id='lovemail-4k' and lovemail_private.lm_view_art(name));
-- Публикация оригиналов только из панели владельца.
drop policy if exists lm_art_insert on storage.objects;
drop policy if exists lm_art_change on storage.objects;
drop policy if exists lm_art_delete on storage.objects;
create policy lm_art_insert on storage.objects as restrictive for insert to public with check(bucket_id<>'lovemail-4k');
create policy lm_art_change on storage.objects as restrictive for update to public using(bucket_id<>'lovemail-4k') with check(bucket_id<>'lovemail-4k');
create policy lm_art_delete on storage.objects as restrictive for delete to public using(bucket_id<>'lovemail-4k');
-- Приватные иллюстрации для установки без ZIP. Данные вносятся только владельцем.
-- Вложений и заказов в этой таблице нет. Статус оплаты проверяет та же политика, что в Storage.
create table if not exists public.lm_card_art (
  card text primary key check (card in ('gold-cats','gold-rose','gold-polar','gold-sails','gold-sakura')),
  svg_gzip text not null check (length(svg_gzip) between 100 and 500000 and left(svg_gzip,4)='H4sI'),
  checksum text not null check (checksum=encode(sha256(decode(svg_gzip,'base64')),'hex'))
);
alter table public.lm_card_art enable row level security;
revoke all on public.lm_card_art from public,anon,authenticated,service_role;
grant select(card,svg_gzip) on public.lm_card_art to authenticated;
grant select(card) on public.lm_card_art to service_role;
drop policy if exists lm_access_illustration on public.lm_card_art;
create policy lm_access_illustration on public.lm_card_art for select to authenticated
  using (lovemail_private.lm_view_art(card||'.webp'));
notify pgrst,'reload schema';
commit;
