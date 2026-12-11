# LoveMail на Supabase + GitHub Pages / Netlify (обновление v3)

## 1. Создай проект в Supabase
1. Зайди на https://supabase.com/ и создай новый проект.
2. Открой **SQL Editor** и создай таблицу `letters` со следующими столбцами:
   - `id` — text, primary key
   - `user_id` — uuid
   - `subject` — text
   - `to_name` — text
   - `from_name` — text
   - `body` — text
   - `photos` — jsonb
   - `favorite` — boolean
   - `created_at` — timestamptz
   - `updated_at` — timestamptz
3. Включи RLS для таблицы и разреши пользователю читать, создавать, изменять и удалять только свои строки.
4. В **Project Settings → API** скопируй:
   - **Project URL** (`https://....supabase.co`)
   - **Publishable / anon key** (`sb_publishable_...` или `eyJ...`)

## 2. Опубликуй сайт
- Файлы из корня репозитория публикуются автоматически через GitHub Pages.
- Можно также загрузить папку на Netlify.

## 3. Подключи при первом запуске
- Открой сайт и введи Project URL и Anon / Publishable Key.
- Для фотографий создай публичный Storage Bucket и укажи его имя в приложении.

## Подключение к интернету
- В шапке отображаются состояния **Онлайн** и **Офлайн**.
- При восстановлении сети приложение обновляет письма и подписку на изменения.
- Если сети нет при сохранении письма, текст остаётся в локальном черновике.
