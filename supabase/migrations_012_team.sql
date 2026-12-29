-- Online accounts and teams for the Hub (run once in the SQL editor). Same rules as the other tables:
-- row level security ON with no policies, so only the "team" edge function (service role) can read or write.

-- One person. Passwords are kept only as a salted PBKDF2 hash.
create table if not exists hub_accounts (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null default '',
  pw_salt text not null,
  pw_hash text not null,
  created_at timestamptz not null default now()
);

-- A computer that's signed in. Only a hash of its key is kept.
create table if not exists hub_sessions (
  token_hash text primary key,
  account_id uuid not null references hub_accounts(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists hub_sessions_account on hub_sessions(account_id);

create table if not exists hub_businesses (
  id text primary key,
  name text not null default '',
  owner_id uuid not null references hub_accounts(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Who is in which business. A person is in one business at a time.
create table if not exists hub_members (
  account_id uuid primary key references hub_accounts(id) on delete cascade,
  business_id text not null references hub_businesses(id) on delete cascade,
  role text not null default 'member',        -- owner | member
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists hub_members_business on hub_members(business_id);

-- Invite codes: each works once, for 7 days.
create table if not exists hub_invites (
  code text primary key,
  business_id text not null references hub_businesses(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- The business's shared Hub data, one row per part (e.g. 'abh-marketing/posts').
create table if not exists hub_docs (
  business_id text not null references hub_businesses(id) on delete cascade,
  key text not null,
  value jsonb,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (business_id, key)
);

-- Jobs only one computer should do (like sending a post), so two open Hubs never both do it.
create table if not exists hub_jobs (
  business_id text not null references hub_businesses(id) on delete cascade,
  key text not null,
  done boolean not null default false,
  at timestamptz not null default now(),
  primary key (business_id, key)
);

-- Wrong passwords and codes, to slow down guessing.
create table if not exists hub_attempts (
  who text not null,
  at timestamptz not null default now()
);
create index if not exists hub_attempts_who on hub_attempts(who, at);

alter table hub_accounts enable row level security;
alter table hub_sessions enable row level security;
alter table hub_businesses enable row level security;
alter table hub_members enable row level security;
alter table hub_invites enable row level security;
alter table hub_docs enable row level security;
alter table hub_jobs enable row level security;
alter table hub_attempts enable row level security;

grant all on hub_accounts, hub_sessions, hub_businesses, hub_members, hub_invites, hub_docs, hub_jobs, hub_attempts to service_role;
