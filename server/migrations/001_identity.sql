-- Identity, access control, audit. Money everywhere is integer minor units (paise, cents).
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists btree_gist;

create table platform_settings (
  key text primary key, value jsonb not null, updated_by uuid, updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  name text not null,
  phone text,
  password_hash text not null,
  status text not null default 'active' check (status in ('active','suspended','deleted')),
  email_verified_at timestamptz,
  mfa_secret text, mfa_pending_secret text, mfa_enabled boolean not null default false, mfa_last_step bigint,
  failed_logins int not null default 0, locked_until timestamptz,
  acquisition_source text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_login_at timestamptz
);

create table roles (key text primary key, name text not null, description text not null default '', is_staff boolean not null default false);
create table role_permissions (role text references roles on delete cascade, permission text not null, primary key (role, permission));
create table user_roles (
  user_id uuid references users on delete cascade, role text references roles on delete restrict,
  granted_by uuid references users, granted_at timestamptz not null default now(), primary key (user_id, role)
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('web','android','ios','api')),
  mfa_passed boolean not null default false,
  user_agent text, ip text,
  created_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null, revoked_at timestamptz
);
create index on sessions (user_id) where revoked_at is null;

create table auth_tokens (
  token_hash text primary key, user_id uuid not null references users on delete cascade,
  purpose text not null check (purpose in ('verify_email','reset_password')),
  expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);

create table addresses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  label text, name text not null, phone text not null, line1 text not null, line2 text, city text not null, region text,
  postal_code text not null, country char(2) not null, is_default boolean not null default false, created_at timestamptz not null default now()
);
create index on addresses (user_id);

create table audit_logs (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  actor_id uuid, action text not null, entity text not null, entity_id text, detail jsonb not null default '{}', ip text
);
create index on audit_logs (entity, entity_id); create index on audit_logs (at desc); create index on audit_logs (actor_id);
create function forbid_change() returns trigger language plpgsql as $$ begin raise exception '% is append-only', tg_table_name; end $$;
create trigger audit_append_only before update or delete on audit_logs for each row execute function forbid_change();

create table data_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users, kind text not null check (kind in ('export','deletion')),
  status text not null default 'pending' check (status in ('pending','completed','rejected','cancelled')),
  reason text, created_at timestamptz not null default now(), completed_at timestamptz, handled_by uuid references users
);
create unique index on data_requests (user_id, kind) where status = 'pending';

create table counters (name text primary key, value bigint not null default 0);
create function next_number(prefix text) returns text language plpgsql as $$
declare v bigint; begin
  insert into counters(name, value) values (prefix, 1) on conflict (name) do update set value = counters.value + 1 returning value into v;
  return prefix || '-' || to_char(now(), 'YYMM') || '-' || lpad(v::text, 6, '0');
end $$;
