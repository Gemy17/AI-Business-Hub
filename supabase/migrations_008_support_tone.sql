-- Support AI: tone, bubble placement, user types (run once; safe to run again).
alter table bots add column if not exists tone text not null default 'simple';      -- simple | friendly | detailed
alter table bots add column if not exists placement jsonb not null default '{}';    -- { side: right|left, x: px, y: px }
alter table bots add column if not exists user_types text not null default '';      -- e.g. "Junior, Parent, Poster"
alter table conversations add column if not exists visitor_type text;              -- which kind of user the visitor is signed in as
