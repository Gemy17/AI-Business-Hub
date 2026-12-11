-- Support AI database (Supabase / Postgres).
-- Every table has row level security ON and no policies, so the public
-- keys can't read anything directly: all access goes through the
-- "support" edge function, which checks the bot's keys.

create extension if not exists pgcrypto;

create table if not exists bots (
  id uuid primary key default gen_random_uuid(),
  public_key text unique not null default ('pk_' || replace(gen_random_uuid()::text, '-', '')),
  owner_secret text unique not null default ('sk_' || encode(gen_random_bytes(24), 'hex')),
  business_name text not null default '',
  bot_name text not null default 'Support',
  greeting text not null default 'Hi! How can I help you today?',
  accent text not null default '#FF6B1A',
  ai_key text,
  instructions text not null default '',
  auto_answer boolean not null default true,  -- "AI answers new questions"
  human_topics text not null default '',      -- one per line: always go to a person
  history_mode text not null default 'off',   -- chat history: off | on | choose
  tone text not null default 'simple',         -- simple | friendly | detailed
  placement jsonb not null default '{}',       -- where the bubble sits: { side, x, y }
  user_types text not null default '',         -- e.g. Junior, Parent, Poster
  created_at timestamptz not null default now()
);

create table if not exists knowledge (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  kind text not null default 'text',          -- text | file | website | template
  title text not null default '',
  source text,
  content text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists knowledge_bot on knowledge(bot_id);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  visitor_id text not null,
  visitor_name text,
  visitor_contact text,
  page_url text,
  status text not null default 'ai',          -- ai | waiting | human | closed
  needed_human boolean not null default false,
  ai_answers int not null default 0,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  handoff_at timestamptz,
  seen_by_owner boolean not null default true,
  rating text,                                 -- yes | no ("Did we answer your question?")
  rated_at timestamptz,
  not_helpful boolean not null default false,
  flagged boolean not null default false,      -- rude, abusive or harmful message (guardrails)
  flag_reason text,
  flagged_at timestamptz,
  flag_seen boolean not null default true,
  visitor_type text                            -- which kind of user (e.g. Junior)
);
create index if not exists conversations_bot on conversations(bot_id, last_message_at desc);

create table if not exists messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  role text not null,                          -- visitor | ai | team | system
  content text not null,
  answer_id uuid,                              -- set when this AI reply came from a learned answer
  created_at timestamptz not null default now()
);
create index if not exists messages_conv on messages(conversation_id, id);

-- Answers the AI worked out itself. Reused only once trusted (a visitor said
-- it helped) or approved by the owner.
create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  question text not null,
  answer text not null,
  status text not null default 'learned',
  source text not null default 'chat',          -- chat | starter (starter Q&A list)
  topic text,
  feedback text,     -- learned | trusted | approved | rejected
  helpful_yes int not null default 0,
  helpful_no int not null default 0,
  conversation_id uuid references conversations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists answers_bot on answers(bot_id, status, created_at desc);

create table if not exists knowledge_templates (
  id text primary key,
  title text not null,
  content text not null
);

alter table bots enable row level security;
alter table knowledge enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table knowledge_templates enable row level security;
alter table answers enable row level security;

-- New Supabase projects don't grant table access automatically.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
