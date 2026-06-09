-- Native Step 2 shared log tables.
-- Do not create native-only food/water tables: native writes to the same
-- public.food_photos and public.water_entries tables used by pacopeptide.com.

-- =========================================
-- food_photos
-- =========================================
-- Existing web convention:
-- - Photo scans and manual meals share public.food_photos.
-- - Manual/native entries use storage_path = null.
create table if not exists public.food_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  storage_path text,
  meal_type text not null default 'meal'
    check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack', 'meal')),
  description text,
  calories_estimate int check (calories_estimate is null or calories_estimate between 0 and 10000),
  protein_g numeric(6,2) check (protein_g is null or protein_g >= 0),
  carbs_g numeric(6,2) check (carbs_g is null or carbs_g >= 0),
  fat_g numeric(6,2) check (fat_g is null or fat_g >= 0),
  created_at timestamptz not null default now()
);

alter table public.food_photos
  alter column storage_path drop not null;

create index if not exists food_photos_user_eaten_at_idx
  on public.food_photos(user_id, eaten_at desc);

alter table public.food_photos
  drop constraint if exists food_photos_storage_path_key;

create unique index if not exists food_photos_storage_path_unique_idx
  on public.food_photos(storage_path)
  where storage_path is not null;

alter table public.food_photos enable row level security;

drop policy if exists "food_photos_own" on public.food_photos;
create policy "food_photos_own"
  on public.food_photos
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete
  on public.food_photos
  to authenticated;

-- =========================================
-- water_entries
-- =========================================
create table if not exists public.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  drank_at timestamptz not null default now(),
  amount_ml numeric(7,2) not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.water_entries enable row level security;

drop policy if exists "water_own" on public.water_entries;
create policy "water_own"
  on public.water_entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists water_user_drank_at_idx
  on public.water_entries(user_id, drank_at desc);

grant select, insert, update, delete
  on public.water_entries
  to authenticated;
