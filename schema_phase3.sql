-- =============================================
-- StudentOS Phase 3 — Multi-Agent Database Schema
-- =============================================

-- =============================================
-- 0. ADD AGENTS_ENABLED COLUMN TO USERS
-- =============================================
alter table public.users
  add column if not exists agents_enabled boolean not null default true;

-- =============================================
-- 1. AGENT ACTIONS TABLE (Permission Layer)
-- =============================================
create table if not exists public.agent_actions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  agent_name text not null,
  action_type text not null,
  payload_json jsonb not null default '{}',
  reasoning text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed')),
  user_approved boolean,
  created_at timestamp with time zone default now(),
  resolved_at timestamp with time zone
);

alter table public.agent_actions enable row level security;

create policy "Users can manage own agent actions"
  on public.agent_actions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_agent_actions_user_id on public.agent_actions(user_id);
create index idx_agent_actions_status on public.agent_actions(status);

-- =============================================
-- 2. REMINDERS TABLE
-- =============================================
create table if not exists public.reminders (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  message text not null,
  type text not null default 'info' check (type in ('info', 'warning', 'urgent')),
  subject text,
  scheduled_at timestamp with time zone default now(),
  sent boolean not null default false,
  dismissed boolean not null default false,
  created_at timestamp with time zone default now()
);

alter table public.reminders enable row level security;

create policy "Users can manage own reminders"
  on public.reminders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_reminders_user_id on public.reminders(user_id);
create index idx_reminders_dismissed on public.reminders(dismissed);

-- =============================================
-- 3. CONFLICTS TABLE
-- =============================================
create table if not exists public.conflicts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  conflict_type text not null,
  description text not null,
  resolved boolean not null default false,
  detected_at timestamp with time zone default now()
);

alter table public.conflicts enable row level security;

create policy "Users can manage own conflicts"
  on public.conflicts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_conflicts_user_id on public.conflicts(user_id);

-- =============================================
-- 4. AGENT LOGS TABLE (Audit Trail)
-- =============================================
create table if not exists public.agent_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  agent_name text not null,
  log_message text not null,
  metadata_json jsonb default '{}',
  created_at timestamp with time zone default now()
);

alter table public.agent_logs enable row level security;

create policy "Users can view own agent logs"
  on public.agent_logs for select
  using (auth.uid() = user_id);

create policy "Users can insert own agent logs"
  on public.agent_logs for insert
  with check (auth.uid() = user_id);

create index idx_agent_logs_user_id on public.agent_logs(user_id);
create index idx_agent_logs_created_at on public.agent_logs(created_at desc);
