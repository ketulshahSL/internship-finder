-- Run this in the Supabase SQL editor to set up tables for Internship Finder.

-- Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  university text,
  major text,
  graduation_year int,
  gpa numeric(3,2),
  skills text[] default '{}',
  preferred_locations text[] default '{}',
  preferred_industries text[] default '{}',
  remote_preference text default 'any',
  bio text,
  resume_text text,
  resume_file_name text,
  linkedin_url text,
  target_companies text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- LinkedIn column for databases created before it existed.
alter table public.profiles add column if not exists linkedin_url text;
-- Target-companies column for databases created before it existed.
alter table public.profiles add column if not exists target_companies text[] default '{}';

-- Applications tracker
create table if not exists public.applications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  internship_id text not null,
  internship_title text not null,
  company text not null,
  status text not null default 'saved',
  applied_at date,
  notes text,
  cover_letter text,
  tailored_resume text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Tailored-resume column for databases created before it existed.
alter table public.applications add column if not exists tailored_resume text;

create index if not exists applications_user_id_idx on public.applications(user_id);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.applications enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = user_id);

create policy "Users can view own applications"
  on public.applications for select
  using (auth.uid() = user_id);

create policy "Users can insert own applications"
  on public.applications for insert
  with check (auth.uid() = user_id);

create policy "Users can update own applications"
  on public.applications for update
  using (auth.uid() = user_id);

create policy "Users can delete own applications"
  on public.applications for delete
  using (auth.uid() = user_id);

-- Optional: auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
