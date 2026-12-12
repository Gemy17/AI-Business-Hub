-- Support AI: remember where the chat bubble was last seen working, so the Hub can show "It's on your website".
alter table bots add column if not exists site_host text;
alter table bots add column if not exists site_url text;
alter table bots add column if not exists site_seen_at timestamptz;
