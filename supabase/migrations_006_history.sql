-- Chat history: off (default), on for everyone, or each visitor chooses.
alter table bots add column if not exists history_mode text not null default 'off';
