create table cart_items (user_id uuid references users on delete cascade, variant_id uuid references variants on delete cascade, qty int not null check (qty between 1 and 100000), added_at timestamptz not null default now(), primary key (user_id, variant_id));
create table wishlist_items (user_id uuid references users on delete cascade, product_id uuid references products on delete cascade, added_at timestamptz not null default now(), primary key (user_id, product_id));

create table business_accounts (
  user_id uuid primary key references users on delete cascade, company text not null, tax_id text, website text, city text, region text, country char(2),
  status text not null default 'pending' check (status in ('pending','verified','rejected')), review_note text,
  reviewed_by uuid references users, reviewed_at timestamptz, created_at timestamptz not null default now()
);

create table promotions (
  id uuid primary key default gen_random_uuid(), code citext not null unique, name text not null, kind text not null check (kind in ('percent','fixed')),
  value bigint not null check (value > 0), min_subtotal_minor bigint not null default 0, max_discount_minor bigint, starts_at timestamptz, ends_at timestamptz,
  usage_limit int, per_user_limit int not null default 1, used int not null default 0,
  status text not null default 'draft' check (status in ('draft','active','paused','ended')), created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 10000)
);

create table orders (
  id uuid primary key default gen_random_uuid(), number text not null unique, user_id uuid not null references users,
  channel text not null check (channel in ('retail','wholesale')), source text not null default 'web' check (source in ('web','android','ios')),
  currency char(3) not null, status text not null default 'pending_payment' check (status in ('pending_payment','confirmed','processing','shipped','delivered','cancelled')),
  payment_method text not null, payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','partially_refunded','refunded','failed')),
  customer jsonb not null, address jsonb not null,
  subtotal_minor bigint not null, discount_minor bigint not null default 0, shipping_minor bigint not null, tax_minor bigint not null, total_minor bigint not null check (total_minor >= 0),
  promotion_id uuid references promotions, idempotency_key text, utm jsonb, po_reference text,
  hold_expires_at timestamptz, cancelled_reason text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), delivered_at timestamptz,
  unique (user_id, idempotency_key)
);
create index on orders (user_id, created_at desc); create index on orders (status); create index on orders (created_at);

create table vendor_orders (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references orders, number text not null unique, vendor_id uuid not null references vendors,
  status text not null default 'pending' check (status in ('pending','confirmed','packed','shipped','delivered','cancelled')),
  subtotal_minor bigint not null, discount_minor bigint not null default 0, shipping_minor bigint not null, tax_minor bigint not null, total_minor bigint not null,
  commission_bps int not null, commission_minor bigint not null, weight_g int not null, settlement_id uuid,
  delivered_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on vendor_orders (vendor_id, created_at desc); create index on vendor_orders (order_id);

create table order_items (
  id uuid primary key default gen_random_uuid(), vendor_order_id uuid not null references vendor_orders, product_id uuid not null references products, variant_id uuid not null references variants,
  name text not null, sku text not null, options jsonb not null default '{}', image_url text, qty int not null check (qty > 0),
  unit_minor bigint not null, line_minor bigint not null, discount_minor bigint not null default 0, tax_minor bigint not null default 0, returned_qty int not null default 0 check (returned_qty >= 0 and returned_qty <= qty)
);
create index on order_items (vendor_order_id); create index on order_items (product_id);

create table reservations (
  id uuid primary key default gen_random_uuid(), order_item_id uuid not null references order_items, warehouse_id uuid not null references warehouses, variant_id uuid not null references variants,
  qty int not null check (qty > 0), state text not null default 'held' check (state in ('held','shipped','released')), created_at timestamptz not null default now()
);
create index on reservations (order_item_id);

create table shipments (
  id uuid primary key default gen_random_uuid(), vendor_order_id uuid not null references vendor_orders, carrier text not null, tracking_number text, tracking_url text,
  status text not null default 'dispatched' check (status in ('dispatched','in_transit','out_for_delivery','delivered','failed')), created_by uuid, created_at timestamptz not null default now()
);
create table shipment_events (id bigint generated always as identity primary key, shipment_id uuid not null references shipments, at timestamptz not null default now(), status text not null, note text, location text);

create table invoices (
  id uuid primary key default gen_random_uuid(), number text not null unique, kind text not null check (kind in ('customer','rfq','booking')),
  order_id uuid references orders, rfq_id uuid, booking_id uuid, vendor_id uuid references vendors, user_id uuid references users, currency char(3) not null,
  lines jsonb not null, subtotal_minor bigint not null, tax_minor bigint not null default 0, total_minor bigint not null check (total_minor >= 0),
  status text not null default 'issued' check (status in ('issued','paid','void')), due_at date, terms text, settlement_id uuid,
  commission_minor bigint not null default 0, fulfilled_at timestamptz, issued_at timestamptz not null default now(), paid_at timestamptz
);
create index on invoices (user_id); create index on invoices (order_id);

create table payments (
  id uuid primary key default gen_random_uuid(), order_id uuid references orders, invoice_id uuid references invoices, user_id uuid references users,
  provider text not null, provider_ref text, amount_minor bigint not null check (amount_minor > 0), currency char(3) not null,
  status text not null default 'initiated' check (status in ('initiated','pending','succeeded','failed','cancelled')),
  refunded_minor bigint not null default 0 check (refunded_minor >= 0 and refunded_minor <= amount_minor),
  failure_reason text, redirect_url text, recorded_by uuid references users, succeeded_at timestamptz, reconciled_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (provider, provider_ref), check ((order_id is null) <> (invoice_id is null))
);
create index on payments (order_id); create index on payments (status);
create unique index one_success_per_order on payments (order_id) where status = 'succeeded';
create unique index one_success_per_invoice on payments (invoice_id) where status = 'succeeded';
create table payment_events (provider text, event_id text, type text, payload jsonb not null, received_at timestamptz not null default now(), result text, primary key (provider, event_id));

create table returns (
  id uuid primary key default gen_random_uuid(), number text not null unique, order_item_id uuid not null references order_items, user_id uuid not null references users, qty int not null check (qty > 0),
  reason text not null, detail text, resolution text not null default 'refund' check (resolution in ('refund','exchange')),
  status text not null default 'requested' check (status in ('requested','approved','rejected','received','closed')), restock boolean, note text, handled_by uuid references users,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table refunds (
  id uuid primary key default gen_random_uuid(), number text not null unique, payment_id uuid not null references payments, order_id uuid references orders, vendor_order_id uuid references vendor_orders, return_id uuid references returns,
  amount_minor bigint not null check (amount_minor > 0), reason text not null, status text not null default 'requested' check (status in ('requested','approved','processing','succeeded','failed','rejected')),
  provider_ref text, requested_by uuid references users, approved_by uuid references users, settlement_id uuid, created_at timestamptz not null default now(), completed_at timestamptz
);

-- Double-entry ledger: every txn's debits equal its credits (enforced at commit).
create table ledger_entries (
  id bigint generated always as identity primary key, txn_id uuid not null, at timestamptz not null default now(), account text not null, vendor_id uuid references vendors,
  currency char(3) not null, debit_minor bigint not null default 0 check (debit_minor >= 0), credit_minor bigint not null default 0 check (credit_minor >= 0),
  ref_type text not null, ref_id text not null, memo text, check ((debit_minor = 0) <> (credit_minor = 0))
);
create index on ledger_entries (txn_id); create index on ledger_entries (account, at); create index on ledger_entries (vendor_id);
create trigger ledger_append_only before update or delete on ledger_entries for each row execute function forbid_change();
create function ledger_balanced() returns trigger language plpgsql as $$ begin
  if exists (select 1 from ledger_entries where txn_id = new.txn_id group by currency having sum(debit_minor) <> sum(credit_minor)) then raise exception 'ledger transaction % is not balanced', new.txn_id; end if; return null; end $$;
create constraint trigger ledger_balance after insert on ledger_entries deferrable initially deferred for each row execute function ledger_balanced();

create table settlements (
  id uuid primary key default gen_random_uuid(), number text not null unique, vendor_id uuid not null references vendors, currency char(3) not null, period_end timestamptz not null,
  gross_minor bigint not null, commission_minor bigint not null, refunds_minor bigint not null, net_minor bigint not null,
  status text not null default 'draft' check (status in ('draft','approved','paid','void')), payout_reference text, created_by uuid references users, approved_by uuid references users, paid_by uuid references users,
  created_at timestamptz not null default now(), paid_at timestamptz
);
alter table vendor_orders add foreign key (settlement_id) references settlements;
alter table refunds add foreign key (settlement_id) references settlements;
alter table invoices add foreign key (settlement_id) references settlements;

create table services (
  id uuid primary key default gen_random_uuid(), vendor_id uuid not null references vendors, slug text not null unique, title text not null, description text not null default '', category text,
  pricing text not null check (pricing in ('fixed','hourly','quote')), price_minor bigint check (price_minor >= 0), duration_min int not null default 60 check (duration_min between 15 and 1440), city text,
  status text not null default 'draft' check (status in ('draft','pending_review','published','rejected','archived')), image_url text, cancel_window_hours int not null default 24,
  rating_avg numeric(3,2), rating_count int not null default 0, created_at timestamptz not null default now(), check (pricing = 'quote' or price_minor is not null)
);
alter table reviews add foreign key (service_id) references services on delete cascade;
create table service_hours (service_id uuid references services on delete cascade, weekday int check (weekday between 0 and 6), opens time not null, closes time not null, check (closes > opens), primary key (service_id, weekday, opens));
create table bookings (
  id uuid primary key default gen_random_uuid(), number text not null unique, service_id uuid not null references services, vendor_id uuid not null references vendors, user_id uuid not null references users,
  starts_at timestamptz not null, ends_at timestamptz not null, status text not null default 'requested' check (status in ('requested','confirmed','completed','cancelled','declined','no_show')),
  price_minor bigint, currency char(3) not null, address text, notes text, cancelled_by text, created_at timestamptz not null default now(), check (ends_at > starts_at),
  constraint no_double_booking exclude using gist (service_id with =, tstzrange(starts_at, ends_at) with &&) where (status in ('requested','confirmed'))
);
alter table reviews add foreign key (booking_id) references bookings;
alter table invoices add foreign key (booking_id) references bookings;
create table booking_messages (id bigint generated always as identity primary key, booking_id uuid not null references bookings, sender_id uuid not null references users, body text not null, at timestamptz not null default now());

create table rfqs (
  id uuid primary key default gen_random_uuid(), number text not null unique, user_id uuid not null references users, title text not null, description text not null, category text, trade_type text not null default 'wholesale',
  qty int not null check (qty > 0), unit text not null default 'units', target_unit_minor bigint, currency char(3) not null, needed_by date, city text, region text, postal_code text, country char(2),
  sample_required boolean not null default false, delivery text not null default 'full' check (delivery in ('full','installments')), quality_requirements text, contact jsonb not null default '{}',
  status text not null default 'open' check (status in ('open','quoted','negotiating','agreed','invoiced','paid','delivered','closed','cancelled')), accepted_quotation_id uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table rfq_vendors (rfq_id uuid references rfqs on delete cascade, vendor_id uuid references vendors, invited_by uuid references users, invited_at timestamptz not null default now(), primary key (rfq_id, vendor_id));
create table quotations (
  id uuid primary key default gen_random_uuid(), number text not null unique, rfq_id uuid not null references rfqs, vendor_id uuid not null references vendors, revision int not null default 1, unit_minor bigint not null check (unit_minor > 0), qty int not null check (qty > 0),
  shipping_minor bigint not null default 0, moq int, lead_time_days int, shipping_terms text, notes text, valid_until date not null, proposed_by text not null default 'vendor' check (proposed_by in ('vendor','buyer')),
  status text not null default 'submitted' check (status in ('submitted','superseded','accepted','declined','withdrawn')), created_by uuid references users, created_at timestamptz not null default now(), unique (rfq_id, vendor_id, revision)
);
create table rfq_messages (id bigint generated always as identity primary key, rfq_id uuid not null references rfqs on delete cascade, vendor_id uuid references vendors, sender_id uuid not null references users, sender_side text not null, body text not null, at timestamptz not null default now());
alter table invoices add foreign key (rfq_id) references rfqs;
