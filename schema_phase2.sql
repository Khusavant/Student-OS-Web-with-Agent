-- =============================================
-- StudentOS Phase 2 — Supabase Database Schema
-- =============================================

-- Enable pgvector extension (requires admin privileges, run in Supabase SQL editor)
create extension if not exists vector;

-- =============================================
-- 1. NOTES TABLE
-- =============================================
create table if not exists public.notes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  raw_text text not null,
  summary jsonb, -- Stores key_points, summary, important_terms
  created_at timestamp with time zone default now()
);

alter table public.notes enable row level security;

create policy "Users can manage own notes"
  on public.notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_notes_user_id on public.notes(user_id);
create index idx_notes_subject_id on public.notes(subject_id);

-- =============================================
-- 2. NOTE CHUNKS TABLE (for Vector Search)
-- =============================================
create table if not exists public.note_chunks (
  id uuid primary key default uuid_generate_v4(),
  note_id uuid not null references public.notes(id) on delete cascade,
  chunk_text text not null,
  embedding vector(768) not null, -- Gemini text-embedding-004 uses 768 dimensions
  created_at timestamp with time zone default now()
);

alter table public.note_chunks enable row level security;

create policy "Users can select chunks of own notes"
  on public.note_chunks for select
  using (exists (
    select 1 from public.notes
    where notes.id = note_chunks.note_id
      and notes.user_id = auth.uid()
  ));

create policy "Users can insert chunks of own notes"
  on public.note_chunks for insert
  with check (exists (
    select 1 from public.notes
    where notes.id = note_chunks.note_id
      and notes.user_id = auth.uid()
  ));

create policy "Users can delete chunks of own notes"
  on public.note_chunks for delete
  using (exists (
    select 1 from public.notes
    where notes.id = note_chunks.note_id
      and notes.user_id = auth.uid()
  ));

create index idx_chunks_note_id on public.note_chunks(note_id);

-- =============================================
-- 3. FLASHCARDS TABLE
-- =============================================
create table if not exists public.flashcards (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  question text not null,
  answer text not null,
  confidence integer not null default 1 check (confidence >= 1 and confidence <= 3),
  last_reviewed timestamp with time zone,
  created_at timestamp with time zone default now()
);

alter table public.flashcards enable row level security;

create policy "Users can manage own flashcards"
  on public.flashcards for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_flashcards_user_id on public.flashcards(user_id);
create index idx_flashcards_note_id on public.flashcards(note_id);

-- =============================================
-- 4. QUIZZES TABLE
-- =============================================
create table if not exists public.quizzes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  questions_json jsonb not null,
  score integer not null,
  taken_at timestamp with time zone default now()
);

alter table public.quizzes enable row level security;

create policy "Users can manage own quizzes"
  on public.quizzes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_quizzes_user_id on public.quizzes(user_id);
create index idx_quizzes_subject_id on public.quizzes(subject_id);

-- =============================================
-- 5. MEMORY STORE TABLE
-- =============================================
create table if not exists public.memory_store (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  key text not null,
  value_text text not null,
  embedding vector(768) not null, -- Gemini text-embedding-004 uses 768 dimensions
  updated_at timestamp with time zone default now()
);

alter table public.memory_store enable row level security;

create policy "Users can manage own memories"
  on public.memory_store for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index idx_memory_user_id on public.memory_store(user_id);

-- =============================================
-- FUNCTIONS: Cosine Similarity Matching
-- =============================================

-- 1. Match note chunks by vector similarity
create or replace function match_note_chunks (
  query_embedding vector(768),
  match_threshold float,
  match_count int,
  filter_note_id uuid
)
returns table (
  id uuid,
  note_id uuid,
  chunk_text text,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    note_chunks.id,
    note_chunks.note_id,
    note_chunks.chunk_text,
    1 - (note_chunks.embedding <=> query_embedding) as similarity
  from note_chunks
  where note_chunks.note_id = filter_note_id
    and 1 - (note_chunks.embedding <=> query_embedding) > match_threshold
  order by note_chunks.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- 2. Match memory entries by vector similarity
create or replace function match_memories (
  query_embedding vector(768),
  match_threshold float,
  match_count int,
  filter_user_id uuid
)
returns table (
  id uuid,
  key text,
  value_text text,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    memory_store.id,
    memory_store.key,
    memory_store.value_text,
    1 - (memory_store.embedding <=> query_embedding) as similarity
  from memory_store
  where memory_store.user_id = filter_user_id
    and 1 - (memory_store.embedding <=> query_embedding) > match_threshold
  order by memory_store.embedding <=> query_embedding
  limit match_count;
end;
$$;
