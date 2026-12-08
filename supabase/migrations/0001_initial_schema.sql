-- =============================================================================
-- QueueLess / 0001_initial_schema.sql
-- =============================================================================
-- WARNING: THIS SCHEMA HAS NOT BEEN APPLIED OR TESTED AGAINST A LIVE SUPABASE
-- PROJECT. Review it carefully and run it in a disposable branch first.
--
-- The SUPABASE SERVICE ROLE KEY IS A DATABASE ADMIN CREDENTIAL. It is
-- server-only: never ship it to the browser, a mobile app, or a client bundle.
--
-- Conventions (mirroring lib/types.ts):
--   * Identifiers are text (the app issues its own ids).
--   * ALL money is BIGINT paise. No floats, no rupees in storage.
--   * All timestamps are timestamptz. Schedules use Asia/Kolkata wall-clock
--     minutes (0=Sunday..6=Saturday, minutes from IST midnight), stored as
--     JSONB exactly like OpeningSchedule / DeliveryWindow in lib/types.ts.
--   * Columns are snake_case; the application maps them to camelCase DTOs.
--   * profiles.id (not auth.users.id) is the app-level user id. The
--     auth_user_id column links to Supabase Auth.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Campuses and delivery geography (public, read-only to clients)
-- -----------------------------------------------------------------------------

create table if not exists public.campuses (
  id          text primary key,
  name        text not null,
  code        text not null unique,
  timezone    text not null default 'Asia/Kolkata'
                check (timezone = 'Asia/Kolkata'),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.campus_locations (
  id                          text primary key,
  campus_id                   text not null references public.campuses(id),
  name                        text not null,
  kind                        text not null
                                check (kind in ('hostel', 'academic', 'other')),
  active                      boolean not null default true,
  travel_minutes_from_vendor  integer not null default 10
                                check (travel_minutes_from_vendor >= 0),
  extra_delivery_fee_paise    bigint not null default 0
                                check (extra_delivery_fee_paise >= 0),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
create index if not exists campus_locations_campus_active_idx
  on public.campus_locations (campus_id, active, name);

create table if not exists public.handoff_points (
  id            text primary key,
  location_id   text not null references public.campus_locations(id) on delete cascade,
  label         text not null,
  instructions  text not null default '',
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists handoff_points_location_active_idx
  on public.handoff_points (location_id, active);

-- -----------------------------------------------------------------------------
-- Vendors, people, and vendor-owned riders
-- -----------------------------------------------------------------------------

create table if not exists public.vendors (
  id                  text primary key,
  slug                text not null unique,
  name                text not null,
  tagline             text not null default '',
  description         text not null default '',
  cuisine             text not null default '',
  image               text not null default '',
  accent              text not null default '',
  pickup_point        text not null default '',
  approval_status     text not null default 'PENDING'
                        check (approval_status in ('PENDING', 'APPROVED', 'SUSPENDED')),
  accepting_orders    boolean not null default false,
  paused              boolean not null default false,
  pause_reason        text not null default '',
  delivery_enabled    boolean not null default false,
  min_order_paise     bigint not null default 0 check (min_order_paise >= 0),
  delivery_fee_paise  bigint not null default 0 check (delivery_fee_paise >= 0),
  prep_time_minutes   integer not null default 15
                        check (prep_time_minutes between 5 and 180),
  capacity            integer not null default 0 check (capacity >= 0),
  payment_methods     text[] not null default array['cash']::text[]
                        check (
                          cardinality(payment_methods) between 1 and 2
                          and payment_methods <@ array['cash', 'upi']::text[]
                        ),
  -- OpeningSchedule: { intervals: TimeInterval[], exceptions: ScheduleException[] }
  schedule            jsonb not null default '{"intervals":[],"exceptions":[]}'::jsonb
                        check (
                          jsonb_typeof(schedule) = 'object'
                          and jsonb_typeof(schedule->'intervals') = 'array'
                          and jsonb_typeof(schedule->'exceptions') = 'array'
                        ),
  -- DeliveryWindow[]; each item has day, startMinute, endMinute and an optional
  -- locationId. endMinute <= startMinute means the window crosses IST midnight.
  delivery_windows    jsonb not null default '[]'::jsonb
                        check (jsonb_typeof(delivery_windows) = 'array'),
  service_location_ids text[] not null default '{}'::text[],
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists vendors_approval_accepting_idx
  on public.vendors (approval_status, accepting_orders, paused);
create index if not exists vendors_service_locations_idx
  on public.vendors using gin (service_location_ids);

create table if not exists public.profiles (
  id               text primary key,
  auth_user_id     uuid unique references auth.users(id) on delete set null,
  email            text not null,
  name             text not null,
  role             text not null default 'student'
                     check (role in ('student', 'vendor_staff', 'rider', 'admin')),
  campus_id        text references public.campuses(id),
  phone            text,
  contact_consent  boolean not null default false,
  active           boolean not null default true,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists profiles_role_active_idx
  on public.profiles (role, active);
create index if not exists profiles_campus_idx
  on public.profiles (campus_id);

create table if not exists public.vendor_memberships (
  id          text primary key,
  user_id     text not null references public.profiles(id) on delete cascade,
  vendor_id   text not null references public.vendors(id) on delete cascade,
  role        text not null
                check (role in ('owner', 'manager', 'kitchen', 'coordinator')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, vendor_id)
);
create index if not exists vendor_memberships_vendor_active_idx
  on public.vendor_memberships (vendor_id, active);
create index if not exists vendor_memberships_user_active_idx
  on public.vendor_memberships (user_id, active);

create table if not exists public.riders (
  id               text primary key,
  user_id          text not null references public.profiles(id) on delete cascade,
  vendor_id        text not null references public.vendors(id) on delete cascade,
  name             text not null,
  phone            text,
  active           boolean not null default true,
  available        boolean not null default false,
  approval_status  text not null default 'PENDING'
                     check (approval_status in ('PENDING', 'APPROVED', 'SUSPENDED')),
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, vendor_id)
);
create index if not exists riders_vendor_status_idx
  on public.riders (vendor_id, active, approval_status);
create index if not exists riders_user_idx
  on public.riders (user_id);

-- -----------------------------------------------------------------------------
-- Menu (option groups and options are normalised, not embedded JSONB)
-- -----------------------------------------------------------------------------

create table if not exists public.menu_categories (
  id          text primary key,
  vendor_id   text not null references public.vendors(id) on delete cascade,
  name        text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists menu_categories_vendor_sort_idx
  on public.menu_categories (vendor_id, sort_order);

create table if not exists public.menu_items (
  id            text primary key,
  vendor_id     text not null references public.vendors(id) on delete cascade,
  category_id   text not null references public.menu_categories(id) on delete cascade,
  name          text not null,
  description   text not null default '',
  price_paise   bigint not null check (price_paise >= 0),
  image         text not null default '',
  veg           boolean not null default true,
  available     boolean not null default true,
  prep_minutes  integer not null default 15 check (prep_minutes between 5 and 180),
  popular       boolean not null default false,
  tags          text[] not null default '{}'::text[],
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists menu_items_vendor_available_idx
  on public.menu_items (vendor_id, available, name);
create index if not exists menu_items_category_idx
  on public.menu_items (category_id, name);

create table if not exists public.option_groups (
  id           text primary key,
  menu_item_id text not null references public.menu_items(id) on delete cascade,
  name         text not null,
  type         text not null check (type in ('single', 'multi')),
  required     boolean not null default false,
  min          integer not null default 0 check (min >= 0),
  max          integer not null default 1 check (max >= 0),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (max >= min)
);
create index if not exists option_groups_item_idx
  on public.option_groups (menu_item_id, sort_order);

create table if not exists public.item_options (
  id           text primary key,
  group_id     text not null references public.option_groups(id) on delete cascade,
  label        text not null,
  price_paise  bigint not null default 0 check (price_paise >= 0),
  available    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists item_options_group_idx
  on public.item_options (group_id, sort_order);

-- -----------------------------------------------------------------------------
-- Student carts and favourites (strictly single-vendor)
-- -----------------------------------------------------------------------------

create table if not exists public.carts (
  user_id     text primary key references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.cart_items (
  id            text primary key,
  cart_user_id  text not null references public.carts(user_id) on delete cascade,
  item_id       text not null references public.menu_items(id) on delete cascade,
  vendor_id     text not null references public.vendors(id) on delete cascade,
  quantity      integer not null default 1 check (quantity between 1 and 20),
  -- CartSelection[]: [{ groupId: text, optionIds: text[] }]
  selections    jsonb not null default '[]'::jsonb
                  check (jsonb_typeof(selections) = 'array'),
  instructions  text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (char_length(instructions) <= 240)
);
create index if not exists cart_items_user_idx
  on public.cart_items (cart_user_id, created_at);

create table if not exists public.favourites (
  user_id     text not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('vendor', 'item')),
  target_id   text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

-- -----------------------------------------------------------------------------
-- Orders (immutable snapshots; state kept in status columns + event log)
-- -----------------------------------------------------------------------------

create table if not exists public.orders (
  id                     text primary key,
  code                   text not null,
  student_id             text not null references public.profiles(id),
  vendor_id              text not null references public.vendors(id),
  status                 text not null
                           check (status in (
                             'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP',
                             'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED',
                             'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'
                           )),
  subtotal_paise         bigint not null check (subtotal_paise >= 0),
  delivery_fee_paise     bigint not null check (delivery_fee_paise >= 0),
  discount_paise         bigint not null default 0 check (discount_paise >= 0),
  total_paise            bigint not null check (total_paise >= 0),
  location_id            text not null references public.campus_locations(id),
  handoff_point_id       text not null references public.handoff_points(id),
  delivery_instructions  text not null default '',
  payment_method         text not null check (payment_method in ('cash', 'upi')),
  prep_minutes           integer not null default 15 check (prep_minutes between 5 and 180),
  -- EtaWindow flattened onto the order for cheap tracker reads.
  eta_earliest           timestamptz not null,
  eta_latest             timestamptz not null,
  eta_updated_at         timestamptz not null,
  eta_basis              text[] not null default '{}'::text[],
  eta_estimate_minutes   integer not null default 0,
  assignment_id          text, -- FK added below (delivery_assignments is created later)
  cancellation_reason    text,
  is_demo                boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists orders_vendor_status_created_idx
  on public.orders (vendor_id, status, created_at desc);
create index if not exists orders_student_created_idx
  on public.orders (student_id, created_at desc);
create index if not exists orders_status_created_idx
  on public.orders (status, created_at desc);
create index if not exists orders_assignment_idx
  on public.orders (assignment_id);
create index if not exists orders_location_idx
  on public.orders (location_id, handoff_point_id);

create table if not exists public.order_items (
  id                text primary key,
  order_id          text not null references public.orders(id) on delete cascade,
  menu_item_id      text not null, -- no FK: menu items may be deleted, snapshots must not
  name              text not null,
  quantity          integer not null check (quantity between 1 and 20),
  unit_price_paise  bigint not null check (unit_price_paise >= 0),
  -- [{ groupName, optionLabel, pricePaise }]
  options           jsonb not null default '[]'::jsonb
                      check (jsonb_typeof(options) = 'array'),
  instructions      text,
  image             text not null default '',
  line_total_paise  bigint not null check (line_total_paise >= 0),
  created_at        timestamptz not null default now()
);
create index if not exists order_items_order_idx
  on public.order_items (order_id);

create table if not exists public.payments (
  id           text primary key,
  order_id     text not null unique references public.orders(id) on delete cascade,
  method       text not null check (method in ('cash', 'upi')),
  status       text not null default 'PENDING_VERIFICATION'
                 check (status in ('PENDING_VERIFICATION', 'PAID', 'NOT_APPLICABLE')),
  verified_by  text references public.profiles(id),
  verified_at  timestamptz,
  note         text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists payments_status_idx
  on public.payments (status, created_at desc);

create table if not exists public.order_status_events (
  id           text primary key,
  order_id     text not null references public.orders(id) on delete cascade,
  from_status  text check (from_status in (
                 'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP',
                 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED',
                 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'
               )),
  to_status    text not null check (to_status in (
                 'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP',
                 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED',
                 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'
               )),
  actor_id     text references public.profiles(id),
  actor_label  text not null,
  at           timestamptz not null default now(),
  note         text
);
create index if not exists order_status_events_order_at_idx
  on public.order_status_events (order_id, at);

create table if not exists public.delivery_assignments (
  id             text primary key,
  order_id       text not null references public.orders(id) on delete cascade,
  vendor_id      text not null references public.vendors(id),
  rider_id       text not null references public.riders(id),
  status         text not null default 'OFFERED'
                   check (status in (
                     'OFFERED', 'ACCEPTED', 'PICKED_UP', 'ON_THE_WAY',
                     'ARRIVED', 'DECLINED', 'COMPLETED'
                   )),
  created_at     timestamptz not null default now(),
  accepted_at    timestamptz,
  picked_up_at   timestamptz,
  completed_at   timestamptz,
  decline_reason text,
  updated_at     timestamptz not null default now()
);
create index if not exists delivery_assignments_order_idx
  on public.delivery_assignments (order_id);
create index if not exists delivery_assignments_rider_status_idx
  on public.delivery_assignments (rider_id, status, created_at desc);
create index if not exists delivery_assignments_vendor_status_idx
  on public.delivery_assignments (vendor_id, status, created_at desc);
-- At most one live offer/assignment per order; declined offers are history.
create unique index if not exists delivery_assignments_one_active_idx
  on public.delivery_assignments (order_id)
  where status <> 'DECLINED';

alter table public.orders
  add constraint orders_assignment_fk
  foreign key (assignment_id) references public.delivery_assignments(id);

-- ETA history (current window is denormalised onto orders for tracker reads).
create table if not exists public.eta_windows (
  id                  bigint generated always as identity primary key,
  order_id            text not null references public.orders(id) on delete cascade,
  earliest            timestamptz not null,
  latest              timestamptz not null,
  updated_at          timestamptz not null,
  basis               text[] not null default '{}'::text[],
  estimate_minutes    integer not null check (estimate_minutes >= 0),
  recomputed_by       text references public.profiles(id),
  created_at          timestamptz not null default now()
);
create index if not exists eta_windows_order_updated_idx
  on public.eta_windows (order_id, updated_at desc);

-- Delivery OTP. NO rider has SELECT on this table. The code is revealed only
-- by the student-scoped RPC get_my_order_otp() and is compared internally by
-- rider_complete(), which never returns it.
create table if not exists public.delivery_otps (
  id            text primary key,
  order_id      text not null unique references public.orders(id) on delete cascade,
  code          text not null check (code ~ '^[0-9]{6}$'),
  attempts      integer not null default 0 check (attempts >= 0),
  max_attempts  integer not null default 5 check (max_attempts between 1 and 10),
  used          boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (attempts <= max_attempts)
);

-- -----------------------------------------------------------------------------
-- Notifications, audit, disputes, idempotency, settings
-- -----------------------------------------------------------------------------

create table if not exists public.notifications (
  id          text primary key,
  user_id     text not null references public.profiles(id) on delete cascade,
  title       text not null,
  body        text not null,
  order_id    text references public.orders(id) on delete set null,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_read_created_idx
  on public.notifications (user_id, read, created_at desc);
create index if not exists notifications_order_idx
  on public.notifications (order_id);

create table if not exists public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     text references public.profiles(id),
  actor_label  text not null,
  action       text not null,
  entity       text not null,
  entity_id    text not null,
  at           timestamptz not null default now(),
  metadata     jsonb not null default '{}'::jsonb
);
create index if not exists audit_logs_at_idx
  on public.audit_logs (at desc);
create index if not exists audit_logs_actor_at_idx
  on public.audit_logs (actor_id, at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity, entity_id, at desc);

create table if not exists public.disputes (
  id           text primary key,
  order_id     text not null references public.orders(id) on delete cascade,
  opened_by    text not null references public.profiles(id),
  reason       text not null check (char_length(reason) >= 5),
  status       text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  resolution   text,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index if not exists disputes_status_created_idx
  on public.disputes (status, created_at desc);
create index if not exists disputes_order_idx
  on public.disputes (order_id);
create index if not exists disputes_opened_by_idx
  on public.disputes (opened_by);

create table if not exists public.idempotency_keys (
  user_id          text not null references public.profiles(id) on delete cascade,
  idempotency_key  text not null check (char_length(idempotency_key) between 8 and 120),
  order_id         text not null references public.orders(id) on delete cascade,
  created_at       timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);
create index if not exists idempotency_keys_created_idx
  on public.idempotency_keys (created_at);

create table if not exists public.platform_settings (
  id                             boolean primary key default true
                                   check (id),
  campus_name                    text not null default 'Campus',
  campus_selector_label          text not null default 'Choose your campus',
  demo_notice                    text not null default '',
  support_email                  text not null default '',
  order_idempotency_ttl_minutes  integer not null default 30
                                   check (order_idempotency_ttl_minutes between 1 and 1440),
  updated_at                     timestamptz not null default now()
);
-- Configuration row, not seed/demo business data.
insert into public.platform_settings (id) values (true)
  on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- updated_at maintenance
-- -----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_campus_locations_updated_at on public.campus_locations;
create trigger trg_campus_locations_updated_at before update on public.campus_locations
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_handoff_points_updated_at on public.handoff_points;
create trigger trg_handoff_points_updated_at before update on public.handoff_points
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_vendors_updated_at on public.vendors;
create trigger trg_vendors_updated_at before update on public.vendors
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_memberships_updated_at on public.vendor_memberships;
create trigger trg_memberships_updated_at before update on public.vendor_memberships
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_riders_updated_at on public.riders;
create trigger trg_riders_updated_at before update on public.riders
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_menu_categories_updated_at on public.menu_categories;
create trigger trg_menu_categories_updated_at before update on public.menu_categories
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_menu_items_updated_at on public.menu_items;
create trigger trg_menu_items_updated_at before update on public.menu_items
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_option_groups_updated_at on public.option_groups;
create trigger trg_option_groups_updated_at before update on public.option_groups
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_item_options_updated_at on public.item_options;
create trigger trg_item_options_updated_at before update on public.item_options
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_carts_updated_at on public.carts;
create trigger trg_carts_updated_at before update on public.carts
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_cart_items_updated_at on public.cart_items;
create trigger trg_cart_items_updated_at before update on public.cart_items
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at before update on public.orders
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at before update on public.payments
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_assignments_updated_at on public.delivery_assignments;
create trigger trg_assignments_updated_at before update on public.delivery_assignments
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_delivery_otps_updated_at on public.delivery_otps;
create trigger trg_delivery_otps_updated_at before update on public.delivery_otps
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_platform_settings_updated_at on public.platform_settings;
create trigger trg_platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.touch_updated_at();

commit;

comment on schema public is
  'QueueLess schema. Money is BIGINT paise; schedules are Asia/Kolkata minutes. NOT applied/tested against a live project. Service role key is server-only.';
