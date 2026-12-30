create table events (id uuid primary key default gen_random_uuid(), name text not null, payload jsonb not null, at timestamptz not null default now());
create table jobs (
  id uuid primary key default gen_random_uuid(), kind text not null, payload jsonb not null default '{}', unique_key text unique, run_at timestamptz not null default now(), attempts int not null default 0, max_attempts int not null default 6,
  status text not null default 'queued' check (status in ('queued','running','done','failed')), locked_at timestamptz, last_error text, created_at timestamptz not null default now(), finished_at timestamptz
);
create index on jobs (run_at) where status = 'queued';
create table notification_templates (key text, channel text check (channel in ('email','sms','whatsapp','push','in_app')), subject text, body text not null, updated_at timestamptz not null default now(), primary key (key, channel));
create table notification_preferences (user_id uuid references users on delete cascade, channel text, topic text, enabled boolean not null, primary key (user_id, channel, topic));
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, title text not null, body text not null, link text, read_at timestamptz, created_at timestamptz not null default now());
create index on notifications (user_id, created_at desc);
create table messages_outbox (
  id uuid primary key default gen_random_uuid(), user_id uuid references users, channel text not null, topic text not null default 'transactional', recipient text not null, subject text, body text not null, template_key text, email_campaign_id uuid references email_campaigns,
  status text not null default 'queued' check (status in ('queued','sent','failed','awaiting_configuration','suppressed')), attempts int not null default 0, provider_ref text, last_error text, created_at timestamptz not null default now(), sent_at timestamptz
);
create index on messages_outbox (status); create index on messages_outbox (user_id);
create unique index on messages_outbox (email_campaign_id, recipient) where email_campaign_id is not null;
create table device_tokens (token text primary key, user_id uuid not null references users on delete cascade, platform text not null check (platform in ('android','ios')), created_at timestamptz not null default now());
create table backup_runs (id bigint generated always as identity primary key, at timestamptz not null default now(), kind text not null check (kind in ('backup','restore_test')), ok boolean not null, detail text not null);
