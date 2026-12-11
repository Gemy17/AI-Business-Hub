-- Tutorial AI tables (run once in the SQL editor). Same rules as Support AI:
-- row level security ON with no policies, so only the "tutorial" edge
-- function (service role) can read or write them.

create extension if not exists pgcrypto;

-- One per business: the website the tutorials run on, and their look.
create table if not exists tutorial_sites (
  id uuid primary key default gen_random_uuid(),
  public_key text unique not null default ('tk_' || replace(gen_random_uuid()::text, '-', '')),
  owner_secret text unique not null default ('ts_' || encode(gen_random_bytes(24), 'hex')),
  business_name text not null default '',
  site_url text not null default '',
  -- character (small data URL), character_name, accent, theme, font, position
  style jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- One per tutorial (e.g. one for Juniors, one for Parents).
create table if not exists tutorials (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references tutorial_sites(id) on delete cascade,
  name text not null default 'Tutorial',
  user_type text not null default '',          -- '' = everyone
  start_when text not null default 'first_login', -- first_login | first_visit | manual
  start_path text not null default '',         -- the page it starts on (also used to tell user types apart)
  steps jsonb not null default '[]'::jsonb,
  status text not null default 'draft',        -- draft | live
  version int not null default 1,              -- bumped when the owner asks to show it again to everyone
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tutorials_site on tutorials(site_id, created_at);

-- Who has started, finished or skipped each tutorial. No AI involved.
create table if not exists tutorial_progress (
  id bigint generated always as identity primary key,
  site_id uuid not null references tutorial_sites(id) on delete cascade,
  tutorial_id uuid not null references tutorials(id) on delete cascade,
  user_id text not null,
  status text not null default 'started',      -- started | finished | skipped
  step int not null default 0,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  unique (tutorial_id, user_id)
);
create index if not exists tutorial_progress_site on tutorial_progress(site_id, updated_at desc);

alter table tutorial_sites enable row level security;
alter table tutorials enable row level security;
alter table tutorial_progress enable row level security;

grant all on tutorial_sites, tutorials, tutorial_progress to service_role;
grant all on all sequences in schema public to service_role;
