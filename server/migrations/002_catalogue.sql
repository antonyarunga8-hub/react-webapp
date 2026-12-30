create table media_assets (
  id uuid primary key default gen_random_uuid(), file_name text not null, mime text not null, size_bytes int not null, sha256 text not null,
  kind text not null default 'image' check (kind in ('image','video','document')),
  origin text not null default 'uploaded' check (origin in ('uploaded','photograph','illustration','generated','legacy')),
  alt text not null default '', title text, tags text[] not null default '{}', licence_note text,
  is_public boolean not null default true, owner_id uuid references users, vendor_id uuid, created_at timestamptz not null default now()
);
create table media_blobs (media_id uuid primary key references media_assets on delete cascade, bytes bytea not null);

create table vendors (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text not null default '',
  kind text not null default 'products' check (kind in ('products','services','both')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  contact_name text, contact_email citext, contact_phone text, city text, region text, country char(2), tax_id text,
  commission_bps int check (commission_bps between 0 and 10000),
  payout_details jsonb not null default '{}', review_note text, logo_id uuid references media_assets,
  reviewed_by uuid references users, reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table media_assets add foreign key (vendor_id) references vendors;
create table vendor_members (
  vendor_id uuid references vendors on delete cascade, user_id uuid references users on delete cascade,
  role text not null default 'owner' check (role in ('owner','staff')), primary key (vendor_id, user_id)
);
create index on vendor_members (user_id);

create table categories (
  id uuid primary key default gen_random_uuid(), parent_id uuid references categories, slug text not null unique, name text not null,
  description text not null default '', icon text, position int not null default 0, active boolean not null default true
);
create table brands (id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, description text not null default '', logo_id uuid references media_assets, active boolean not null default true);

create table products (
  id uuid primary key default gen_random_uuid(), legacy_id text unique,
  vendor_id uuid not null references vendors, category_id uuid references categories, brand_id uuid references brands,
  slug text not null unique, name text not null, description text not null default '', specs jsonb not null default '[]', tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','pending_review','published','rejected','archived')),
  is_demo boolean not null default false,
  retail_enabled boolean not null default true, wholesale_enabled boolean not null default false,
  weight_g int not null default 0 check (weight_g >= 0), tax_bps int check (tax_bps between 0 and 10000),
  returnable boolean not null default true, emoji text, featured boolean not null default false,
  seo_title text, seo_description text, review_note text, published_at timestamptz,
  rating_avg numeric(3,2), rating_count int not null default 0,
  search tsvector generated always as (setweight(to_tsvector('simple', name), 'A') || setweight(to_tsvector('english', description), 'C')) stored,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on products using gin (search); create index on products using gin (name gin_trgm_ops);
create index on products (status, category_id); create index on products (vendor_id);

create table variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
  sku text not null, name text not null default 'Standard', options jsonb not null default '{}',
  price_minor bigint not null check (price_minor >= 0), compare_at_minor bigint check (compare_at_minor > price_minor),
  wholesale_price_minor bigint check (wholesale_price_minor >= 0), wholesale_moq int not null default 1 check (wholesale_moq > 0),
  cost_minor bigint check (cost_minor >= 0), active boolean not null default true, position int not null default 0, unique (product_id, sku)
);
create index on variants (product_id);
create table price_tiers (variant_id uuid references variants on delete cascade, min_qty int check (min_qty > 1), price_minor bigint not null check (price_minor >= 0), primary key (variant_id, min_qty));
create table product_images (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
  media_id uuid references media_assets, url text, alt text not null default '', position int not null default 0, check (media_id is not null or url is not null)
);
create index on product_images (product_id);

create table warehouses (
  id uuid primary key default gen_random_uuid(), vendor_id uuid references vendors, name text not null, code text not null unique,
  city text, region text, country char(2), address text, active boolean not null default true
);
create table stock_levels (
  warehouse_id uuid references warehouses, variant_id uuid references variants on delete cascade,
  on_hand int not null default 0, reserved int not null default 0, reorder_point int not null default 0,
  primary key (warehouse_id, variant_id), check (on_hand >= 0), check (reserved >= 0), check (reserved <= on_hand)
);
create index on stock_levels (variant_id);
create table stock_movements (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  warehouse_id uuid not null references warehouses, variant_id uuid not null references variants,
  kind text not null check (kind in ('receipt','adjustment','sale','return','transfer_in','transfer_out')),
  qty int not null check (qty <> 0), balance_after int not null, reference text, note text, actor_id uuid
);
create index on stock_movements (variant_id, at desc);
create trigger stock_movements_append_only before update or delete on stock_movements for each row execute function forbid_change();

create table reviews (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users, product_id uuid references products on delete cascade, service_id uuid,
  order_item_id uuid, booking_id uuid, rating int not null check (rating between 1 and 5), title text, body text not null default '',
  status text not null default 'pending' check (status in ('pending','published','rejected')), vendor_reply text, moderated_by uuid references users,
  created_at timestamptz not null default now(), check ((product_id is null) <> (service_id is null))
);
create unique index on reviews (user_id, product_id) where product_id is not null;
create unique index on reviews (user_id, booking_id) where booking_id is not null;
