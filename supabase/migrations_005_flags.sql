-- Guardrails: chats where someone was rude, abusive or asked for something harmful.
alter table conversations add column if not exists flagged boolean not null default false;
alter table conversations add column if not exists flag_reason text;
alter table conversations add column if not exists flagged_at timestamptz;
alter table conversations add column if not exists flag_seen boolean not null default true;
