-- Hotel Management System: schema cho Supabase (1 project, mỗi domain một schema).
-- Không dùng tên "auth" vì Supabase đã giữ schema đó, nên domain đăng nhập là auth_svc.
-- Worker kết nối bằng role postgres qua connection string; các schema này KHÔNG được
-- expose qua PostgREST và bị chặn với anon/authenticated nên anon key không chạm được dữ liệu.

create schema if not exists hms_common;
create schema if not exists auth_svc;
create schema if not exists room_svc;
create schema if not exists guest_svc;
create schema if not exists booking_svc;
create schema if not exists payment_svc;
create schema if not exists inventory_svc;
create schema if not exists history_svc;

create or replace function hms_common.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── auth_svc ───────────────────────────────────────────────────
create table if not exists auth_svc.hotels (
  id uuid primary key default gen_random_uuid(),
  name varchar(255) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auth_svc.branches (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references auth_svc.hotels(id) on delete cascade,
  name varchar(255) not null,
  invite_code varchar(50) unique,
  invite_code_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auth_svc.users (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid references auth_svc.hotels(id) on delete set null,
  branch_id uuid references auth_svc.branches(id) on delete set null,
  username varchar(255) not null unique,
  email varchar(255) not null unique,
  password varchar(255) not null,
  role varchar(50) not null check (role in ('admin', 'staff')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_users_hotel_id on auth_svc.users(hotel_id);

create table if not exists auth_svc.admin_hotels (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth_svc.users(id) on delete cascade,
  hotel_id uuid not null references auth_svc.hotels(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (admin_id, hotel_id)
);
create index if not exists idx_admin_hotels_hotel_id on auth_svc.admin_hotels(hotel_id);

create table if not exists auth_svc.refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth_svc.users(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_refresh_tokens_user_id on auth_svc.refresh_tokens(user_id);

-- ── room_svc ───────────────────────────────────────────────────
create table if not exists room_svc.rooms (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  room_number varchar(50) not null,
  floor int,
  type varchar(50),
  base_price decimal(10,2) not null default 0,
  hourly_base_price decimal(10,2) not null default 0,
  hourly_extra_price decimal(10,2) not null default 0,
  status varchar(50) not null default 'available'
    check (status in ('available', 'occupied', 'cleaning', 'maintenance')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unique_branch_room unique (branch_id, room_number)
);

-- ── guest_svc ──────────────────────────────────────────────────
create table if not exists guest_svc.guests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  full_name varchar(100) not null,
  phone varchar(20),
  id_number varchar(20),
  loyalty_points int not null default 0,
  is_blacklisted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_guests_branch_id on guest_svc.guests(branch_id);

-- ── booking_svc ────────────────────────────────────────────────
-- room_id / guest_id / created_by cố ý không có FK: lịch sử booking phải sống sót
-- khi phòng, khách hay nhân viên bị xóa.
create table if not exists booking_svc.bookings (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  room_id uuid not null,
  guest_id uuid not null,
  created_by uuid not null,
  booking_type varchar(20) not null default 'daily'
    check (booking_type in ('hourly', 'daily', 'overnight')),
  check_in timestamptz not null default now(),
  check_out timestamptz,
  status varchar(20) not null default 'active'
    check (status in ('active', 'completed', 'cancelled')),
  total_amount decimal(10,2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_bookings_branch_id on booking_svc.bookings(branch_id);
create index if not exists idx_bookings_room_id on booking_svc.bookings(room_id);
create index if not exists idx_bookings_status on booking_svc.bookings(status);
-- Mỗi phòng chỉ có tối đa một booking đang active (chặn double booking ở tầng DB).
create unique index if not exists uq_bookings_one_active_per_room
  on booking_svc.bookings(room_id) where status = 'active';

-- ── payment_svc ────────────────────────────────────────────────
create table if not exists payment_svc.payments (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  booking_id uuid not null references booking_svc.bookings(id) on delete cascade,
  amount decimal(10,2) not null,
  method varchar(20) check (method in ('cash', 'transfer', 'card')),
  status varchar(20) not null default 'pending'
    check (status in ('pending', 'success', 'failed')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_payments_branch_id on payment_svc.payments(branch_id);
create index if not exists idx_payments_booking_id on payment_svc.payments(booking_id);
-- Mỗi booking chỉ có tối đa một khoản thanh toán thành công.
create unique index if not exists uq_payments_one_success_per_booking
  on payment_svc.payments(booking_id) where status = 'success';

-- ── inventory_svc ──────────────────────────────────────────────
create table if not exists inventory_svc.services (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  name varchar(100) not null,
  description text,
  price decimal(10,2) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_services_branch_id on inventory_svc.services(branch_id);

create table if not exists inventory_svc.booking_services (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references booking_svc.bookings(id) on delete cascade,
  service_id uuid not null references inventory_svc.services(id),
  quantity int not null default 1 check (quantity > 0),
  total_price decimal(10,2) not null,
  status varchar(20) not null default 'delivered'
    check (status in ('ordered', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_booking_services_booking_id on inventory_svc.booking_services(booking_id);

-- ── history_svc ────────────────────────────────────────────────
create table if not exists history_svc.history_logs (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references auth_svc.branches(id) on delete cascade,
  room_id uuid not null,
  room_number varchar(50) not null,
  booking_id uuid not null,
  action varchar(20) not null check (action in ('check_in', 'check_out')),
  performed_by uuid not null,
  performed_by_username varchar(100) not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_history_logs_branch_created
  on history_svc.history_logs(branch_id, created_at desc);

-- ── updated_at triggers ────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'auth_svc.hotels', 'auth_svc.branches', 'auth_svc.users',
    'room_svc.rooms', 'guest_svc.guests', 'booking_svc.bookings',
    'payment_svc.payments', 'inventory_svc.services', 'inventory_svc.booking_services'
  ] loop
    execute format('drop trigger if exists trg_set_updated_at on %s', t);
    execute format(
      'create trigger trg_set_updated_at before update on %s
         for each row execute function hms_common.set_updated_at()', t);
  end loop;
end $$;

-- ── Khóa truy cập từ Supabase Data API ─────────────────────────
-- Bật RLS không policy trên mọi bảng (deny-all với anon/authenticated) và thu hồi quyền schema.
do $$
declare
  r record;
  s text;
begin
  for r in
    select schemaname, tablename from pg_tables
    where schemaname in ('auth_svc','room_svc','guest_svc','booking_svc','payment_svc','inventory_svc','history_svc')
  loop
    execute format('alter table %I.%I enable row level security', r.schemaname, r.tablename);
  end loop;

  foreach s in array array[
    'hms_common','auth_svc','room_svc','guest_svc','booking_svc','payment_svc','inventory_svc','history_svc'
  ] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on schema %I from anon', s);
      execute format('revoke all on all tables in schema %I from anon', s);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on schema %I from authenticated', s);
      execute format('revoke all on all tables in schema %I from authenticated', s);
    end if;
  end loop;
end $$;
