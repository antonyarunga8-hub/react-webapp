create table crm_contacts (
  id uuid primary key default gen_random_uuid(), kind text not null default 'customer' check (kind in ('customer','business','vendor','supplier','prospect')), name text not null, email citext, phone text, company text, city text, country char(2),
  user_id uuid unique references users, vendor_id uuid references vendors, supplier_id uuid references suppliers, owner_id uuid references users, lifecycle text not null default 'lead' check (lifecycle in ('lead','onboarding','first_purchase','repeat','at_risk','lapsed')),
  tags text[] not null default '{}', source text, preferred_channel text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index on crm_contacts (email) where email is not null; create index on crm_contacts (owner_id);
create table consents (id bigint generated always as identity primary key, contact_id uuid not null references crm_contacts on delete cascade, channel text not null check (channel in ('email','sms','whatsapp','push')), purpose text not null default 'marketing', granted boolean not null, source text not null, at timestamptz not null default now(), recorded_by uuid references users);
create index on consents (contact_id, channel, at desc);
create table interactions (id bigint generated always as identity primary key, contact_id uuid not null references crm_contacts on delete cascade, kind text not null, summary text not null, detail jsonb not null default '{}', actor_id uuid references users, at timestamptz not null default now());
create index on interactions (contact_id, at desc);
create table leads (
  id uuid primary key default gen_random_uuid(), name text not null, email citext, phone text, company text, source text not null, interest text, message text, detail jsonb not null default '{}', estimated_value_minor bigint,
  status text not null default 'new' check (status in ('new','contacted','qualified','unqualified','converted')), score int not null default 0, score_reasons jsonb not null default '[]', owner_id uuid references users, next_follow_up timestamptz,
  contact_id uuid references crm_contacts, deal_id uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on leads (status, score desc);
create table deals (
  id uuid primary key default gen_random_uuid(), title text not null, contact_id uuid not null references crm_contacts, lead_id uuid references leads, owner_id uuid references users, stage text not null default 'qualification' check (stage in ('qualification','proposal','negotiation','won','lost')),
  amount_minor bigint not null default 0, currency char(3) not null, probability int not null default 10 check (probability between 0 and 100), expected_close date, lost_reason text, created_at timestamptz not null default now(), closed_at timestamptz
);
create table deal_events (id bigint generated always as identity primary key, deal_id uuid not null references deals on delete cascade, from_stage text, to_stage text, note text, actor_id uuid references users, at timestamptz not null default now());
create table segments (id uuid primary key default gen_random_uuid(), name text not null unique, description text not null default '', rules jsonb not null default '[]', created_by uuid references users, created_at timestamptz not null default now());
create table staff_tasks (
  id uuid primary key default gen_random_uuid(), department text not null check (department in ('sales','marketing','support','procurement','operations')), title text not null, detail text, status text not null default 'open' check (status in ('open','in_progress','blocked','done','cancelled')), priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assignee_id uuid references users, due_at timestamptz, entity text, entity_id text, created_by uuid references users, created_at timestamptz not null default now(), completed_at timestamptz
);
create index on staff_tasks (assignee_id, status);

create table automation_rules (id uuid primary key default gen_random_uuid(), name text not null, event text not null, conditions jsonb not null default '[]', action text not null check (action in ('create_task','assign_lead','send_notification','add_tag','set_lifecycle','escalate_ticket')), params jsonb not null default '{}', delay_minutes int not null default 0 check (delay_minutes >= 0), enabled boolean not null default false, created_by uuid references users, created_at timestamptz not null default now());
create table automation_runs (id uuid primary key default gen_random_uuid(), rule_id uuid not null references automation_rules on delete cascade, event_id uuid not null, status text not null default 'queued' check (status in ('queued','succeeded','skipped','failed')), attempts int not null default 0, result text, created_at timestamptz not null default now(), finished_at timestamptz, unique (rule_id, event_id));

create table tickets (
  id uuid primary key default gen_random_uuid(), number text not null unique, user_id uuid not null references users, vendor_id uuid references vendors, order_id uuid references orders, subject text not null, category text not null default 'general', priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','pending_customer','escalated','resolved','closed')), assignee_id uuid references users, first_response_due timestamptz not null, resolution_due timestamptz not null, first_responded_at timestamptz, resolved_at timestamptz,
  csat int check (csat between 1 and 5), csat_comment text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on tickets (status, resolution_due); create index on tickets (user_id);
create table ticket_messages (id uuid primary key default gen_random_uuid(), ticket_id uuid not null references tickets on delete cascade, sender_id uuid not null references users, from_staff boolean not null, internal boolean not null default false, body text not null, media_id uuid references media_assets, at timestamptz not null default now(), check (from_staff or not internal));
create table sla_policies (priority text primary key, first_response_minutes int not null, resolution_minutes int not null);
insert into sla_policies values ('low',1440,10080),('normal',480,4320),('high',120,1440),('urgent',30,480);
