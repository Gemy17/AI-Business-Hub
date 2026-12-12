-- Visitor Pulse AI tables (run once in the SQL editor). Same rules as the other tools:
-- row level security ON with no policies, so only the "pulse" edge function
-- (service role) can read or write them. No AI is used anywhere in Visitor Pulse.

create extension if not exists pgcrypto;

-- One per business: the pop-up's question, choices and look.
create table if not exists pulse_sites (
  id uuid primary key default gen_random_uuid(),
  public_key text unique not null default ('vp_' || replace(gen_random_uuid()::text, '-', '')),
  owner_secret text unique not null default ('vs_' || encode(gen_random_bytes(24), 'hex')),
  business_name text not null default '',
  site_url text not null default '',
  -- greeting, question, choices [{id,label,action,url,message}], other, other_prompt, thanks, when {delay,pages,paths,how_often}
  config jsonb not null default '{}'::jsonb,
  -- accent, accent_ink, bg, ink, button, button_ink, font, head_font, radius, position, logo
  style jsonb not null default '{}'::jsonb,
  live boolean not null default true,
  -- where the pop-up was last seen running
  site_host text,
  site_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- What visitors did: the pop-up was shown, answered (with their choice) or closed.
create table if not exists pulse_events (
  id bigint generated always as identity primary key,
  site_id uuid not null references pulse_sites(id) on delete cascade,
  kind text not null,                 -- shown | answered | closed
  choice_id text,
  choice_label text,
  other_text text,
  page_path text,
  visitor_id text,
  created_at timestamptz not null default now()
);
create index if not exists pulse_events_site on pulse_events(site_id, created_at desc);
create index if not exists pulse_events_visitor on pulse_events(site_id, visitor_id, kind);

alter table pulse_sites enable row level security;
alter table pulse_events enable row level security;

grant all on pulse_sites, pulse_events to service_role;
grant all on all sequences in schema public to service_role;
