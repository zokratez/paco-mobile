-- Native Step 2 water logging.
-- Food logging already uses the existing public.food_photos table from web.

create table if not exists public.water_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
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
