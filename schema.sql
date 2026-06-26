-- =============================================
-- StudentOS Phase 1 — Supabase Database Schema
-- =============================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- =============================================
-- 1. USERS TABLE
-- =============================================
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text,
  created_at timestamp with time zone default now()
);

-- Enable Row Level Security
alter table public.users enable row level security;

-- Users can read/update their own row
create policy "Users can view own profile"
  on public.users for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.users for update
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.users for insert
  with check (auth.uid() = id);

-- =============================================
-- 2. SUBJECTS TABLE
-- =============================================
create table if not exists public.subjects (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  exam_date date not null,
  priority text not null default 'medium',
  confidence integer not null default 3 check (confidence >= 1 and confidence <= 5),
  total_hours_needed integer not null default 10,
  created_at timestamp with time zone default now()
);

alter table public.subjects enable row level security;

create policy "Users can manage own subjects"
  on public.subjects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_subjects_user_id on public.subjects(user_id);

-- =============================================
-- 3. STUDY SESSIONS TABLE
-- =============================================
create table if not exists public.study_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  date date not null,
  hours_planned numeric(4,1) not null default 0,
  hours_done numeric(4,1) not null default 0,
  created_at timestamp with time zone default now()
);

alter table public.study_sessions enable row level security;

create policy "Users can manage own sessions"
  on public.study_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_sessions_user_id on public.study_sessions(user_id);
create index idx_sessions_date on public.study_sessions(date);

-- =============================================
-- 4. STUDY PLANS TABLE
-- =============================================
create table if not exists public.study_plans (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  week_start date not null,
  plan_json jsonb not null,
  created_at timestamp with time zone default now()
);

alter table public.study_plans enable row level security;

create policy "Users can manage own plans"
  on public.study_plans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_plans_user_id on public.study_plans(user_id);

-- =============================================
-- TRIGGER: Auto-create user profile on signup
-- =============================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
