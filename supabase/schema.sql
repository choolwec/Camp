-- Run this once in the Supabase SQL editor. It creates the registration and sync tables with row level security.
-- Personal details live only in "campers". The public app can add a row but can never read one back.

create table if not exists public.campers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  age int not null check (age between 16 and 30),
  parent_name text not null check (char_length(parent_name) between 2 and 80),
  parent_phone text not null check (char_length(parent_phone) between 6 and 20),
  consent_participation boolean not null check (consent_participation),
  consent_photos boolean not null default false,
  notes text check (char_length(notes) <= 500),
  team text,
  created_at timestamptz not null default now()
);
alter table public.campers enable row level security;

-- Leaders are Supabase users whose email is listed here. Add rows in the dashboard.
create table if not exists public.leaders (email text primary key);
alter table public.leaders enable row level security;

create policy "anyone can register" on public.campers for insert to anon, authenticated with check (true);
create policy "leaders read campers" on public.campers for select to authenticated
  using (exists (select 1 from public.leaders l where l.email = (auth.jwt() ->> 'email')));
create policy "leaders update campers" on public.campers for update to authenticated
  using (exists (select 1 from public.leaders l where l.email = (auth.jwt() ->> 'email')));
-- No delete policy: only the dashboard (project owner) can delete, e.g. after the retention date.

-- Points, stamps and votes. No personal details: first names and team ids only.
create table if not exists public.events (
  id text primary key check (char_length(id) <= 40),
  t bigint not null,
  dev text not null check (char_length(dev) <= 40),
  type text not null check (type in ('points','stamp','badge','met','vote','nomination','letter','void')),
  team text check (char_length(team) <= 10),
  cid text check (char_length(cid) <= 40),
  who text check (char_length(who) <= 40),
  pts int check (pts between -100 and 100),
  reason text check (char_length(reason) <= 120),
  ref text check (char_length(ref) <= 60),
  meta jsonb not null default '{}' check (pg_column_size(meta) < 1000),
  received_at timestamptz not null default now()
);
alter table public.events enable row level security;
create policy "app can add events" on public.events for insert to anon with check (true);
create policy "app can read events" on public.events for select to anon using (type <> 'letter');
create index if not exists events_received on public.events (received_at, id);
