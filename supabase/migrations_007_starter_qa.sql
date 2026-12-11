-- Support AI: starter Q&A list (run once; safe to run again).
-- answers.status gains 'draft' (written by the AI from the business's info, waiting for the owner to check).
alter table answers add column if not exists source text not null default 'chat';   -- chat (worked out in a chat) | starter (starter Q&A list)
alter table answers add column if not exists topic text;
alter table answers add column if not exists feedback text;                         -- the owner's last note on what was wrong
