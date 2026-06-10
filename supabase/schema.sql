-- =========================================================
-- PARTS-customer 受発注システム  DBスキーマ（Supabase/PostgreSQL用）
-- 現在のデモ版（localStorage）を本番運用へ移行する際に適用する。
-- =========================================================

-- 得意先（整備工場・部品商）
create table customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tel text,
  fax text,
  created_at timestamptz not null default now()
);

-- アカウント（Supabase Auth の users と紐付け）
create table profiles (
  id uuid primary key references auth.users(id),
  name text not null,
  role text not null check (role in ('admin', 'customer')),
  customer_id uuid references customers(id)
);

-- 仕入先マスタ（兵庫部品、神姫産業 など）
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  fax text
);

-- 案件（見積依頼〜発注〜発送）
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  customer_id uuid not null references customers(id),
  channel text not null default 'system' check (channel in ('system', 'tel', 'fax')),
  status text not null default 'quote_request'
    check (status in ('quote_request','quoted','order_request','ordered','shipped','done')),
  -- 車両情報
  vehicle_reg_no text, vehicle_model text, vehicle_katashiki text,
  vehicle_vin text, vehicle_year text, vehicle_engine text,
  supplier_id uuid references suppliers(id),
  due_date date,            -- 予定納期
  note text,
  quote_note text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- 依頼部品（手入力行）
create table order_parts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  name text, part_no text, qty int not null default 1, note text
);

-- 消耗部品行（カテゴリ→部品の2段選択）
create table order_consumables (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  category text not null, item text not null, qty int not null default 1
);

-- 見積明細
create table quote_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  name text, part_no text, qty int not null default 1,
  unit_price numeric, ordered boolean default false
);

-- 添付（写真・イラスト・分解図。実体は Supabase Storage）
create table attachments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  kind text not null check (kind in ('photo', 'illustration')),
  storage_path text not null,
  created_at timestamptz not null default now()
);

-- 進捗履歴
create table order_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  status text not null,
  changed_by uuid references profiles(id),
  changed_at timestamptz not null default now()
);

-- RLS: 得意先は自社の案件のみ参照可、admin は全件
alter table orders enable row level security;
create policy admin_all on orders for all
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy customer_own on orders for select
  using (customer_id = (select customer_id from profiles where id = auth.uid()));
