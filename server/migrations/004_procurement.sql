create table suppliers (
  id uuid primary key default gen_random_uuid(), name text not null, status text not null default 'prospect' check (status in ('prospect','under_review','verified','suspended')),
  user_id uuid references users, contact_name text, contact_email citext, contact_phone text, website text, city text, country char(2), categories text[] not null default '{}', source_of_record text, notes text,
  verification_evidence text, verified_by uuid references users, verified_at timestamptz, created_by uuid references users, created_at timestamptz not null default now(),
  check (status <> 'verified' or (verification_evidence is not null and verified_by is not null))
);
create table supplier_documents (id uuid primary key default gen_random_uuid(), supplier_id uuid not null references suppliers on delete cascade, kind text not null, reference text, media_id uuid references media_assets, expires_on date, status text not null default 'unverified' check (status in ('unverified','verified','rejected','expired')), checked_by uuid references users, created_at timestamptz not null default now());
create table sourcing_requests (
  id uuid primary key default gen_random_uuid(), number text not null unique, title text not null, specification text not null, category text, qty int not null check (qty > 0), target_unit_minor bigint, quality_requirements text, needed_by date,
  status text not null default 'open' check (status in ('open','quoting','awarded','cancelled')), requested_by uuid references users, assigned_to uuid references users, created_at timestamptz not null default now()
);
create table supplier_quotes (
  id uuid primary key default gen_random_uuid(), sourcing_request_id uuid not null references sourcing_requests, supplier_id uuid not null references suppliers, unit_minor bigint not null check (unit_minor > 0), currency char(3) not null, moq int, lead_time_days int, shipping_terms text, valid_until date,
  document_reference text not null, notes text, status text not null default 'received' check (status in ('received','shortlisted','awarded','declined')), recorded_by uuid references users, created_at timestamptz not null default now()
);
create table purchase_orders (
  id uuid primary key default gen_random_uuid(), number text not null unique, supplier_id uuid not null references suppliers, warehouse_id uuid not null references warehouses, sourcing_request_id uuid references sourcing_requests, currency char(3) not null, total_minor bigint not null default 0,
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','sent','partially_received','received','cancelled','rejected')), shipping_terms text, expected_on date, notes text,
  requested_by uuid not null references users, approved_by uuid references users, approved_at timestamptz, created_at timestamptz not null default now()
);
create table purchase_order_lines (id uuid primary key default gen_random_uuid(), purchase_order_id uuid not null references purchase_orders on delete cascade, variant_id uuid references variants, description text not null, qty int not null check (qty > 0), received_qty int not null default 0, rejected_qty int not null default 0, unit_minor bigint not null check (unit_minor >= 0), check (received_qty + rejected_qty <= qty));
create table goods_receipts (id uuid primary key default gen_random_uuid(), number text not null unique, purchase_order_id uuid not null references purchase_orders, received_by uuid references users, received_at timestamptz not null default now(), lines jsonb not null, note text);
create table supplier_invoices (id uuid primary key default gen_random_uuid(), supplier_id uuid not null references suppliers, purchase_order_id uuid references purchase_orders, reference text not null, amount_minor bigint not null check (amount_minor > 0), currency char(3) not null, due_on date, status text not null default 'received' check (status in ('received','approved','paid','disputed')), paid_reference text, created_at timestamptz not null default now(), paid_at timestamptz, unique (supplier_id, reference));
create table expenses (id uuid primary key default gen_random_uuid(), category text not null, description text not null, amount_minor bigint not null check (amount_minor > 0), currency char(3) not null, incurred_on date not null, reference text, recorded_by uuid references users, created_at timestamptz not null default now());
