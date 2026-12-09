create table if not exists public.kotoba_user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  words jsonb not null default '[]'::jsonb,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.kotoba_user_data enable row level security;

drop policy if exists "Users can read their own Kotoba data" on public.kotoba_user_data;
create policy "Users can read their own Kotoba data"
  on public.kotoba_user_data for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own Kotoba data" on public.kotoba_user_data;
create policy "Users can insert their own Kotoba data"
  on public.kotoba_user_data for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own Kotoba data" on public.kotoba_user_data;
create policy "Users can update their own Kotoba data"
  on public.kotoba_user_data for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
