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

create table if not exists public.kotoba_vocabulary (
  id text primary key,
  word jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint kotoba_vocabulary_word_id_matches check ((word ->> 'id') = id)
);

alter table public.kotoba_vocabulary enable row level security;

drop policy if exists "Anyone can read Kotoba vocabulary" on public.kotoba_vocabulary;
create policy "Anyone can read Kotoba vocabulary"
  on public.kotoba_vocabulary for select
  to anon, authenticated
  using (true);

drop policy if exists "Signed-in users can add Kotoba vocabulary" on public.kotoba_vocabulary;
create policy "Signed-in users can add Kotoba vocabulary"
  on public.kotoba_vocabulary for insert
  to authenticated
  with check ((select auth.uid()) is not null and updated_by = (select auth.uid()));

drop policy if exists "Signed-in users can edit Kotoba vocabulary" on public.kotoba_vocabulary;
create policy "Signed-in users can edit Kotoba vocabulary"
  on public.kotoba_vocabulary for update
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null and updated_by = (select auth.uid()));

grant select on public.kotoba_vocabulary to anon, authenticated;
grant insert, update on public.kotoba_vocabulary to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'kotoba_vocabulary'
  ) then
    alter publication supabase_realtime add table public.kotoba_vocabulary;
  end if;
end
$$;
