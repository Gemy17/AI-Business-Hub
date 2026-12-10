-- The AI tries every new question first: "AI answers new questions" is on by default.
alter table bots alter column auto_answer set default true;
update bots set auto_answer = true;
