-- DO NOT AUTO-APPLY.
-- SAM-83 Goals 2.0 proposal. This migration is file-only until Sam and Claude
-- verify it against production Supabase.

create table if not exists public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_type text not null,
  target_value numeric(12, 3) not null,
  target_unit text not null,
  source text not null default 'user',
  status text not null default 'active',
  starts_at date not null default current_date,
  ends_at date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_goals_source_check
    check (source in ('user', 'paco_recommended')),
  constraint user_goals_status_check
    check (status in ('active', 'paused', 'completed', 'archived')),
  constraint user_goals_target_value_check
    check (target_value >= 0)
);

alter table public.user_goals enable row level security;

create policy "user_goals_own"
  on public.user_goals
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists user_goals_user_status_idx
  on public.user_goals (user_id, status, starts_at desc);

create index if not exists user_goals_user_type_idx
  on public.user_goals (user_id, goal_type, status);
