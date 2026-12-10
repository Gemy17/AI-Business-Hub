-- Support AI: the AI answers new questions and learns (run once; safe to run again).
alter table bots add column if not exists auto_answer boolean not null default false;
alter table bots add column if not exists human_topics text not null default '';

alter table conversations add column if not exists rating text;            -- yes | no
alter table conversations add column if not exists rated_at timestamptz;
alter table conversations add column if not exists not_helpful boolean not null default false;

alter table messages add column if not exists answer_id uuid;

create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  question text not null,
  answer text not null,
  status text not null default 'learned',     -- learned (unchecked) | trusted (a visitor said it helped) | approved (owner) | rejected
  helpful_yes int not null default 0,
  helpful_no int not null default 0,
  conversation_id uuid references conversations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists answers_bot on answers(bot_id, status, created_at desc);
alter table answers enable row level security;
grant all on answers to service_role;

-- Junior Jobs: topics that always go to a person.
update bots set human_topics = 'Payments, charges and refunds
Problems with someone''s own account (signing in, bank details, deleting an account)
Anything about a child''s safety or wellbeing'
where human_topics = '' and id in (select bot_id from knowledge where kind = 'template' and title ilike '%junior jobs%');
