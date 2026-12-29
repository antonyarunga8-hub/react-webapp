-- A phone receives notifications only while the session that registered it is signed in.
delete from device_tokens;
alter table device_tokens add column session_id uuid not null references sessions on delete cascade;
create index on device_tokens (session_id);
-- Where a notification leads when it is opened.
alter table messages_outbox add column link text;
