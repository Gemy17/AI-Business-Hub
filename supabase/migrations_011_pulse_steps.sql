-- Visitor Pulse: follow-up answers, contact details (leads) and what visitors did next.
-- Run once in the SQL editor after migrations_010_pulse.sql.
alter table pulse_events add column if not exists data jsonb;
-- kind is now one of: shown | answered | closed | details | went | arrived | acted | lead | handoff
create index if not exists pulse_events_kind on pulse_events(site_id, kind, created_at desc);
