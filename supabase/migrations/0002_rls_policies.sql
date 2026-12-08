-- =============================================================================
-- QueueLess / 0002_rls_policies.sql
-- =============================================================================
-- WARNING: NOT APPLIED OR TESTED AGAINST A LIVE SUPABASE PROJECT.
-- The Supabase SERVICE ROLE KEY bypasses RLS and is SERVER-ONLY. Never expose
-- it to a browser, mobile client, or client-side bundle.
--
-- All tables are RLS-enabled. Default is deny; the policies below are the
-- entire explicit allow-list. Mutating RPCs live in 0003 and are intentionally
-- the only write path for sensitive state (orders, OTPs, audit, idempotency).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Helpers used by policies and protected-field triggers.
-- SECURITY DEFINER + pinned search_path prevents RLS recursion and search-path
-- hijacking. Keep these STABLE and free of side effects.
-- -----------------------------------------------------------------------------

-- VOLATILE is required: PostgreSQL may constant-fold IMMUTABLE functions with
-- constant arguments, which would reuse the same generated id across calls.
create or replace function public.new_id(p_prefix text)
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  select p_prefix || '_' || substr(md5(clock_timestamp()::text || random()::text), 1, 24);
$$;

create or replace function public.internal_context()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(current_setting('ql.internal', true), '') = '1';
$$;

create or replace function public.current_profile_id()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id from public.profiles p where p.auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role from public.profiles p
   where p.auth_user_id = auth.uid() and p.active limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
     where p.auth_user_id = auth.uid() and p.role = 'admin' and p.active
  );
$$;

create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_profile_role() = 'student';
$$;

create or replace function public.is_rider()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_profile_role() = 'rider';
$$;

create or replace function public.current_rider_id()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id from public.riders r
    join public.profiles p on p.id = r.user_id
   where p.auth_user_id = auth.uid() and r.active
   limit 1;
$$;

-- Mirrors vendorRoleCan() in lib/state-machine.ts exactly.
-- owner/manager: everything; kitchen: orders only;
-- coordinator: orders, riders, analytics (NOT menu/settings/finances).
create or replace function public.vendor_role_can(p_role text, p_capability text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case p_role
    when 'owner' then p_capability in ('orders','menu','settings','riders','finances','analytics')
    when 'manager' then p_capability in ('orders','menu','settings','riders','finances','analytics')
    when 'kitchen' then p_capability = 'orders'
    when 'coordinator' then p_capability in ('orders','riders','analytics')
    else false
  end;
$$;

create or replace function public.has_vendor_capability(p_vendor_id text, p_capability text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
      or exists (
        select 1 from public.vendor_memberships m
         where m.vendor_id = p_vendor_id
           and m.user_id = public.current_profile_id()
           and m.active
           and public.vendor_role_can(m.role, p_capability)
      );
$$;

create or replace function public.is_assigned_rider(p_order_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.delivery_assignments a
      join public.riders r on r.id = a.rider_id
      join public.profiles p on p.id = r.user_id
     where a.order_id = p_order_id
       and a.rider_id = public.current_rider_id()
       and a.status <> 'DECLINED'
  );
$$;

create or replace function public.can_read_order(p_order_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
      or exists (
        select 1 from public.orders o
         where o.id = p_order_id
           and (
             o.student_id = public.current_profile_id()
             or public.has_vendor_capability(o.vendor_id, 'orders')
             or public.is_assigned_rider(o.id)
           )
      );
$$;

create or replace function public.vendor_is_public(p_vendor_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.vendors v
     where v.id = p_vendor_id
       and v.approval_status = 'APPROVED'
       and v.accepting_orders
       and not v.paused
  );
$$;

-- getVendorOpenState() port: schedule exceptions, weekly intervals, midnight
-- crossing windows, approval/pause flags. All times are Asia/Kolkata.
create or replace function public.vendor_is_open_now(p_vendor_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with v as (
    select * from public.vendors where id = p_vendor_id
  ),
  ist as (
    select
      (now() at time zone 'Asia/Kolkata')::date as d,
      (extract(isodow from (now() at time zone 'Asia/Kolkata'))::int % 7) as dow,
      (extract(hour from (now() at time zone 'Asia/Kolkata'))::int * 60
        + extract(minute from (now() at time zone 'Asia/Kolkata'))::int) as minute
    from v
  ),
  eff as (
    select v.*, ist.dow, ist.minute,
           (select e from jsonb_array_elements(v.schedule->'exceptions') e
             where e->>'date' = to_char(ist.d, 'YYYY-MM-DD') limit 1) as exception
      from v cross join ist
  )
  select
    eff.approval_status = 'APPROVED'
    and eff.accepting_orders
    and not eff.paused
    and coalesce((eff.exception->>'closed')::boolean, false) = false
    and exists (
      select 1
        from jsonb_array_elements(
          case when eff.exception is null
               then eff.schedule->'intervals'
               else eff.exception->'intervals' end
        ) iv
       where (iv->>'day')::int = eff.dow
         and (
           case when (iv->>'endMinute')::int > (iv->>'startMinute')::int
             then eff.minute >= (iv->>'startMinute')::int
              and eff.minute <  (iv->>'endMinute')::int
             else eff.minute >= (iv->>'startMinute')::int
               or eff.minute <  (iv->>'endMinute')::int
           end
         )
    )
  from eff;
$$;

-- canDeliverTo() port: enabled + service location + optional per-location
-- delivery windows. An empty window list means "all hours".
create or replace function public.vendor_can_deliver_to(p_vendor_id text, p_location_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with v as (
    select * from public.vendors
     where id = p_vendor_id
       and delivery_enabled
       and service_location_ids @> array[p_location_id]::text[]
  ),
  ist as (
    select
      (extract(isodow from (now() at time zone 'Asia/Kolkata'))::int % 7) as dow,
      (extract(hour from (now() at time zone 'Asia/Kolkata'))::int * 60
        + extract(minute from (now() at time zone 'Asia/Kolkata'))::int) as minute
    from v
  ),
  wins as (
    select w, ist.dow, ist.minute
      from v cross join ist cross join jsonb_array_elements(v.delivery_windows) w
     where w->>'locationId' is null or w->>'locationId' = p_location_id
  )
  select exists (select 1 from v)
     and (
       not exists (select 1 from wins)
       or exists (
         select 1 from wins
          where (wins.w->>'day')::int = wins.dow
            and (
              case when (wins.w->>'endMinute')::int > (wins.w->>'startMinute')::int
                then wins.minute >= (wins.w->>'startMinute')::int
                 and wins.minute <  (wins.w->>'endMinute')::int
                else wins.minute >= (wins.w->>'startMinute')::int
                  or wins.minute <  (wins.w->>'endMinute')::int
              end
            )
       )
     );
$$;

-- canTransition() port. DELIVERED is listed here to mirror the TS machine, but
-- transition_order() deliberately refuses it: completion requires rider_complete(otp).
create or replace function public.can_transition(p_from text, p_to text, p_actor text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from (values
        ('PLACED','ACCEPTED','vendor'),
        ('PLACED','REJECTED','vendor'),
        ('PLACED','CANCELLED','student'),
        ('ACCEPTED','PREPARING','vendor'),
        ('ACCEPTED','CANCELLED','student'),
        ('PREPARING','READY_FOR_PICKUP','vendor'),
        ('PREPARING','CANCELLED','student'),
        ('READY_FOR_PICKUP','PICKED_UP','rider'),
        ('PICKED_UP','ON_THE_WAY','rider'),
        ('PICKED_UP','DELIVERY_FAILED','rider'),
        ('ON_THE_WAY','ARRIVED','rider'),
        ('ON_THE_WAY','DELIVERY_FAILED','rider'),
        ('ARRIVED','DELIVERED','rider'),
        ('ARRIVED','DELIVERY_FAILED','rider')
      ) as t(from_status, to_status, actor)
     where t.from_status = p_from
       and t.to_status = p_to
       and t.actor = p_actor
  );
$$;

-- Provision a student profile when a Supabase Auth user signs up. Private
-- profiles are never publicly insertable.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, auth_user_id, email, name, role, contact_consent, active)
  values (
    public.new_id('u'),
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data->>'name', ''),
             nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Student'),
    'student',
    false,
    true
  )
  on conflict (auth_user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- Protected-field triggers (defence in depth alongside RLS)
-- -----------------------------------------------------------------------------

create or replace function public.enforce_immutable_row()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'This record is immutable; append a new record instead.'
    using errcode = '42501';
end;
$$;

create or replace function public.enforce_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.internal_context() or public.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.auth_user_id is distinct from old.auth_user_id
     or new.email is distinct from old.email
     or new.role is distinct from old.role
     or new.active is distinct from old.active
     or new.is_demo is distinct from old.is_demo then
    raise exception 'Profile identity, email, role and active status are admin-managed.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_rider_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.internal_context() or public.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.vendor_id is distinct from old.vendor_id
     or new.approval_status is distinct from old.approval_status
     or new.created_at is distinct from old.created_at then
    raise exception 'Rider identity, vendor and approval status are admin-managed.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_order_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.internal_context() or public.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.code is distinct from old.code
     or new.student_id is distinct from old.student_id
     or new.vendor_id is distinct from old.vendor_id
     or new.status is distinct from old.status
     or new.subtotal_paise is distinct from old.subtotal_paise
     or new.delivery_fee_paise is distinct from old.delivery_fee_paise
     or new.discount_paise is distinct from old.discount_paise
     or new.total_paise is distinct from old.total_paise
     or new.location_id is distinct from old.location_id
     or new.handoff_point_id is distinct from old.handoff_point_id
     or new.payment_method is distinct from old.payment_method
     or new.prep_minutes is distinct from old.prep_minutes
     or new.eta_earliest is distinct from old.eta_earliest
     or new.eta_latest is distinct from old.eta_latest
     or new.eta_updated_at is distinct from old.eta_updated_at
     or new.eta_basis is distinct from old.eta_basis
     or new.eta_estimate_minutes is distinct from old.eta_estimate_minutes
     or new.assignment_id is distinct from old.assignment_id
     or new.cancellation_reason is distinct from old.cancellation_reason
     or new.created_at is distinct from old.created_at then
    raise exception 'Order state changes must go through transition_order() or the delivery RPCs.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_assignment_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.internal_context() or public.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.order_id is distinct from old.order_id
     or new.vendor_id is distinct from old.vendor_id
     or new.rider_id is distinct from old.rider_id
     or new.status is distinct from old.status
     or new.created_at is distinct from old.created_at
     or new.accepted_at is distinct from old.accepted_at
     or new.picked_up_at is distinct from old.picked_up_at
     or new.completed_at is distinct from old.completed_at then
    raise exception 'Assignment progress must go through respond_assignment() or the rider RPCs.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_payment_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.internal_context() or public.is_admin() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.order_id is distinct from old.order_id
     or new.method is distinct from old.method
     or new.created_at is distinct from old.created_at then
    raise exception 'Payment identity and method cannot be changed.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_single_vendor_cart()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.cart_items ci
     where ci.cart_user_id = new.cart_user_id
       and ci.vendor_id <> new.vendor_id
  ) then
    raise exception 'One checkout covers one vendor. Remove the other vendor''s items first.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_events_immutable on public.order_status_events;
create trigger trg_events_immutable
  before update or delete on public.order_status_events
  for each row execute function public.enforce_immutable_row();
drop trigger if exists trg_audit_immutable on public.audit_logs;
create trigger trg_audit_immutable
  before update or delete on public.audit_logs
  for each row execute function public.enforce_immutable_row();

drop trigger if exists trg_profile_fields on public.profiles;
create trigger trg_profile_fields before update on public.profiles
  for each row execute function public.enforce_profile_fields();
drop trigger if exists trg_rider_fields on public.riders;
create trigger trg_rider_fields before update on public.riders
  for each row execute function public.enforce_rider_fields();
drop trigger if exists trg_order_fields on public.orders;
create trigger trg_order_fields before update on public.orders
  for each row execute function public.enforce_order_fields();
drop trigger if exists trg_assignment_fields on public.delivery_assignments;
create trigger trg_assignment_fields before update on public.delivery_assignments
  for each row execute function public.enforce_assignment_fields();
drop trigger if exists trg_payment_fields on public.payments;
create trigger trg_payment_fields before update on public.payments
  for each row execute function public.enforce_payment_fields();
drop trigger if exists trg_cart_single_vendor on public.cart_items;
create trigger trg_cart_single_vendor before insert or update on public.cart_items
  for each row execute function public.enforce_single_vendor_cart();

-- -----------------------------------------------------------------------------
-- Privileges. RLS still applies; no anon write privileges are granted anywhere.
-- -----------------------------------------------------------------------------

grant select on public.campuses, public.campus_locations, public.handoff_points,
  public.vendors, public.menu_categories, public.menu_items, public.option_groups,
  public.item_options, public.platform_settings to anon, authenticated;

-- Explicit DML privileges for authenticated users: RLS decides which rows.
-- TRUNCATE is deliberately NOT granted. Anon gets no write privileges at all.
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete, truncate on all tables in schema public from anon;

-- Policy helpers are safe for anon to execute (they never leak rows).
grant execute on function public.current_profile_id() to anon, authenticated;
grant execute on function public.current_profile_role() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_student() to anon, authenticated;
grant execute on function public.is_rider() to anon, authenticated;
grant execute on function public.current_rider_id() to anon, authenticated;
grant execute on function public.vendor_role_can(text, text) to anon, authenticated;
grant execute on function public.has_vendor_capability(text, text) to anon, authenticated;
grant execute on function public.is_assigned_rider(text) to anon, authenticated;
grant execute on function public.can_read_order(text) to anon, authenticated;
grant execute on function public.vendor_is_public(text) to anon, authenticated;
grant execute on function public.vendor_is_open_now(text) to anon, authenticated;
grant execute on function public.vendor_can_deliver_to(text, text) to anon, authenticated;
grant execute on function public.can_transition(text, text, text) to anon, authenticated;
grant execute on function public.internal_context() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- RLS enablement (every table, no exceptions)
-- -----------------------------------------------------------------------------

alter table public.campuses enable row level security;
alter table public.campus_locations enable row level security;
alter table public.handoff_points enable row level security;
alter table public.vendors enable row level security;
alter table public.profiles enable row level security;
alter table public.vendor_memberships enable row level security;
alter table public.riders enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.option_groups enable row level security;
alter table public.item_options enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.favourites enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.order_status_events enable row level security;
alter table public.delivery_assignments enable row level security;
alter table public.eta_windows enable row level security;
alter table public.delivery_otps enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.disputes enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.platform_settings enable row level security;

-- -----------------------------------------------------------------------------
-- Policies: public / shared reference data
-- -----------------------------------------------------------------------------

drop policy if exists campuses_public_read on public.campuses;
create policy campuses_public_read on public.campuses
  for select to anon, authenticated using (active);
drop policy if exists campuses_admin_all on public.campuses;
create policy campuses_admin_all on public.campuses
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists locations_public_read on public.campus_locations;
create policy locations_public_read on public.campus_locations
  for select to anon, authenticated using (active);
drop policy if exists locations_admin_all on public.campus_locations;
create policy locations_admin_all on public.campus_locations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists handoff_public_read on public.handoff_points;
create policy handoff_public_read on public.handoff_points
  for select to anon, authenticated using (
    active and exists (
      select 1 from public.campus_locations l
       where l.id = handoff_points.location_id and l.active
    )
  );
drop policy if exists handoff_admin_all on public.handoff_points;
create policy handoff_admin_all on public.handoff_points
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists platform_settings_public_read on public.platform_settings;
create policy platform_settings_public_read on public.platform_settings
  for select to anon, authenticated using (true);
drop policy if exists platform_settings_admin_update on public.platform_settings;
create policy platform_settings_admin_update on public.platform_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Policies: vendors and menu (public read limited to approved/accepting shops)
-- -----------------------------------------------------------------------------

drop policy if exists vendors_public_read on public.vendors;
create policy vendors_public_read on public.vendors
  for select to anon, authenticated using (
    approval_status = 'APPROVED' and accepting_orders and not paused
  );
drop policy if exists vendors_staff_read on public.vendors;
create policy vendors_staff_read on public.vendors
  for select to authenticated using (
    exists (
      select 1 from public.vendor_memberships m
       where m.vendor_id = vendors.id and m.user_id = public.current_profile_id() and m.active
    )
  );
drop policy if exists vendors_staff_update on public.vendors;
create policy vendors_staff_update on public.vendors
  for update to authenticated
  using (public.has_vendor_capability(id, 'settings'))
  with check (public.has_vendor_capability(id, 'settings'));
drop policy if exists vendors_admin_all on public.vendors;
create policy vendors_admin_all on public.vendors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists categories_public_read on public.menu_categories;
create policy categories_public_read on public.menu_categories
  for select to anon, authenticated using (public.vendor_is_public(vendor_id));
drop policy if exists categories_staff_all on public.menu_categories;
create policy categories_staff_all on public.menu_categories
  for all to authenticated
  using (public.has_vendor_capability(vendor_id, 'menu'))
  with check (public.has_vendor_capability(vendor_id, 'menu'));
drop policy if exists categories_admin_all on public.menu_categories;
create policy categories_admin_all on public.menu_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists menu_items_public_read on public.menu_items;
create policy menu_items_public_read on public.menu_items
  for select to anon, authenticated using (
    available and public.vendor_is_public(vendor_id)
  );
drop policy if exists menu_items_staff_all on public.menu_items;
create policy menu_items_staff_all on public.menu_items
  for all to authenticated
  using (public.has_vendor_capability(vendor_id, 'menu'))
  with check (public.has_vendor_capability(vendor_id, 'menu'));
drop policy if exists menu_items_admin_all on public.menu_items;
create policy menu_items_admin_all on public.menu_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists option_groups_public_read on public.option_groups;
create policy option_groups_public_read on public.option_groups
  for select to anon, authenticated using (
    exists (
      select 1 from public.menu_items mi
       where mi.id = option_groups.menu_item_id
         and mi.available and public.vendor_is_public(mi.vendor_id)
    )
  );
drop policy if exists option_groups_staff_all on public.option_groups;
create policy option_groups_staff_all on public.option_groups
  for all to authenticated using (
    exists (
      select 1 from public.menu_items mi
       where mi.id = option_groups.menu_item_id
         and public.has_vendor_capability(mi.vendor_id, 'menu')
    )
  ) with check (
    exists (
      select 1 from public.menu_items mi
       where mi.id = option_groups.menu_item_id
         and public.has_vendor_capability(mi.vendor_id, 'menu')
    )
  );
drop policy if exists option_groups_admin_all on public.option_groups;
create policy option_groups_admin_all on public.option_groups
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists item_options_public_read on public.item_options;
create policy item_options_public_read on public.item_options
  for select to anon, authenticated using (
    available and exists (
      select 1 from public.option_groups og
        join public.menu_items mi on mi.id = og.menu_item_id
       where og.id = item_options.group_id
         and mi.available and public.vendor_is_public(mi.vendor_id)
    )
  );
drop policy if exists item_options_staff_all on public.item_options;
create policy item_options_staff_all on public.item_options
  for all to authenticated using (
    exists (
      select 1 from public.option_groups og
        join public.menu_items mi on mi.id = og.menu_item_id
       where og.id = item_options.group_id
         and public.has_vendor_capability(mi.vendor_id, 'menu')
    )
  ) with check (
    exists (
      select 1 from public.option_groups og
        join public.menu_items mi on mi.id = og.menu_item_id
       where og.id = item_options.group_id
         and public.has_vendor_capability(mi.vendor_id, 'menu')
    )
  );
drop policy if exists item_options_admin_all on public.item_options;
create policy item_options_admin_all on public.item_options
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Policies: profiles, memberships, riders
-- -----------------------------------------------------------------------------

drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles
  for select to authenticated using (id = public.current_profile_id());
drop policy if exists profiles_vendor_read on public.profiles;
create policy profiles_vendor_read on public.profiles
  for select to authenticated using (
    exists (
      select 1 from public.vendor_memberships m
       where m.user_id = profiles.id and m.active
         and public.has_vendor_capability(m.vendor_id, 'settings')
    )
    or exists (
      select 1 from public.riders r
       where r.user_id = profiles.id
         and public.has_vendor_capability(r.vendor_id, 'riders')
    )
    or exists (
      select 1 from public.orders o
       where o.student_id = profiles.id
         and public.has_vendor_capability(o.vendor_id, 'orders')
    )
  );
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = public.current_profile_id())
  with check (id = public.current_profile_id());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists memberships_self_read on public.vendor_memberships;
create policy memberships_self_read on public.vendor_memberships
  for select to authenticated using (user_id = public.current_profile_id());
drop policy if exists memberships_vendor_read on public.vendor_memberships;
create policy memberships_vendor_read on public.vendor_memberships
  for select to authenticated using (
    public.has_vendor_capability(vendor_id, 'settings')
  );
-- Membership writes are admin-only: non-admins must not grant roles.
drop policy if exists memberships_admin_all on public.vendor_memberships;
create policy memberships_admin_all on public.vendor_memberships
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists riders_self_read on public.riders;
create policy riders_self_read on public.riders
  for select to authenticated using (user_id = public.current_profile_id());
drop policy if exists riders_vendor_read on public.riders;
create policy riders_vendor_read on public.riders
  for select to authenticated using (public.has_vendor_capability(vendor_id, 'riders'));
drop policy if exists riders_self_update on public.riders;
create policy riders_self_update on public.riders
  for update to authenticated
  using (user_id = public.current_profile_id())
  with check (user_id = public.current_profile_id());
drop policy if exists riders_vendor_update on public.riders;
create policy riders_vendor_update on public.riders
  for update to authenticated
  using (public.has_vendor_capability(vendor_id, 'riders'))
  with check (public.has_vendor_capability(vendor_id, 'riders'));
drop policy if exists riders_admin_all on public.riders;
create policy riders_admin_all on public.riders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- NB: no public SELECT policy. Rider phone is disclosed to the assigned
-- student only through get_assigned_rider_contact() after acceptance.

-- -----------------------------------------------------------------------------
-- Policies: carts and favourites (students, own rows only)
-- -----------------------------------------------------------------------------

drop policy if exists carts_student_all on public.carts;
create policy carts_student_all on public.carts
  for all to authenticated
  using (user_id = public.current_profile_id() and public.is_student())
  with check (user_id = public.current_profile_id() and public.is_student());
drop policy if exists cart_items_student_all on public.cart_items;
create policy cart_items_student_all on public.cart_items
  for all to authenticated
  using (cart_user_id = public.current_profile_id() and public.is_student())
  with check (cart_user_id = public.current_profile_id() and public.is_student());
drop policy if exists carts_admin_all on public.carts;
create policy carts_admin_all on public.carts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cart_items_admin_all on public.cart_items;
create policy cart_items_admin_all on public.cart_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists favourites_student_all on public.favourites;
create policy favourites_student_all on public.favourites
  for all to authenticated
  using (user_id = public.current_profile_id() and public.is_student())
  with check (user_id = public.current_profile_id() and public.is_student());
drop policy if exists favourites_admin_all on public.favourites;
create policy favourites_admin_all on public.favourites
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Policies: orders and their child records
-- -----------------------------------------------------------------------------

-- SELECT: owner student, vendor staff with the 'orders' capability, the
-- assigned rider, or an admin. UPDATE uses the same scope; protected-field
-- triggers force all state transitions through the RPCs in 0003.
drop policy if exists orders_scoped_read on public.orders;
create policy orders_scoped_read on public.orders
  for select to authenticated using (
    student_id = public.current_profile_id()
    or public.has_vendor_capability(vendor_id, 'orders')
    or public.is_assigned_rider(id)
    or public.is_admin()
  );
drop policy if exists orders_scoped_update on public.orders;
create policy orders_scoped_update on public.orders
  for update to authenticated
  using (
    student_id = public.current_profile_id()
    or public.has_vendor_capability(vendor_id, 'orders')
    or public.is_assigned_rider(id)
  )
  with check (
    student_id = public.current_profile_id()
    or public.has_vendor_capability(vendor_id, 'orders')
    or public.is_assigned_rider(id)
  );
-- INSERT/DELETE are intentionally RPC-only (create_order owns the whole flow).
drop policy if exists orders_admin_all on public.orders;
create policy orders_admin_all on public.orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists order_items_scoped_read on public.order_items;
create policy order_items_scoped_read on public.order_items
  for select to authenticated using (public.can_read_order(order_id));
drop policy if exists order_items_admin_all on public.order_items;
create policy order_items_admin_all on public.order_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists events_scoped_read on public.order_status_events;
create policy events_scoped_read on public.order_status_events
  for select to authenticated using (public.can_read_order(order_id));
-- No INSERT/UPDATE/DELETE policy: events are written by SECURITY DEFINER RPCs
-- and are immutable by trigger.
drop policy if exists events_admin_read on public.order_status_events;
create policy events_admin_read on public.order_status_events
  for select to authenticated using (public.is_admin());

drop policy if exists eta_scoped_read on public.eta_windows;
create policy eta_scoped_read on public.eta_windows
  for select to authenticated using (public.can_read_order(order_id));
drop policy if exists eta_admin_all on public.eta_windows;
create policy eta_admin_all on public.eta_windows
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Payments: visible to the owning student and vendor finances staff only.
-- Never visible to riders or other students.
drop policy if exists payments_scoped_read on public.payments;
create policy payments_scoped_read on public.payments
  for select to authenticated using (
    exists (
      select 1 from public.orders o
       where o.id = payments.order_id
         and (
           o.student_id = public.current_profile_id()
           or public.has_vendor_capability(o.vendor_id, 'finances')
         )
    )
    or public.is_admin()
  );
drop policy if exists payments_finances_update on public.payments;
create policy payments_finances_update on public.payments
  for update to authenticated using (
    exists (
      select 1 from public.orders o
       where o.id = payments.order_id
         and public.has_vendor_capability(o.vendor_id, 'finances')
    )
  ) with check (
    exists (
      select 1 from public.orders o
       where o.id = payments.order_id
         and public.has_vendor_capability(o.vendor_id, 'finances')
    )
  );
drop policy if exists payments_admin_all on public.payments;
create policy payments_admin_all on public.payments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Assignments: students see the assignment on their own order, vendor staff
-- with orders/riders capability see their vendor's, riders see only their own.
drop policy if exists assignments_scoped_read on public.delivery_assignments;
create policy assignments_scoped_read on public.delivery_assignments
  for select to authenticated using (
    public.can_read_order(order_id)
    or rider_id = public.current_rider_id()
    or public.is_admin()
  );
drop policy if exists assignments_vendor_update on public.delivery_assignments;
create policy assignments_vendor_update on public.delivery_assignments
  for update to authenticated
  using (public.has_vendor_capability(vendor_id, 'riders'))
  with check (public.has_vendor_capability(vendor_id, 'riders'));
drop policy if exists assignments_rider_update on public.delivery_assignments;
create policy assignments_rider_update on public.delivery_assignments
  for update to authenticated
  using (rider_id = public.current_rider_id())
  with check (rider_id = public.current_rider_id());
drop policy if exists assignments_admin_all on public.delivery_assignments;
create policy assignments_admin_all on public.delivery_assignments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- OTPs: admin only at the table level. Students get the code through
-- get_my_order_otp(); riders can only SUBMIT a code to rider_complete().
drop policy if exists delivery_otps_admin_all on public.delivery_otps;
create policy delivery_otps_admin_all on public.delivery_otps
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- Policies: notifications, audit, disputes, idempotency
-- -----------------------------------------------------------------------------

drop policy if exists notifications_own_all on public.notifications;
create policy notifications_own_all on public.notifications
  for all to authenticated
  using (user_id = public.current_profile_id())
  with check (user_id = public.current_profile_id());
drop policy if exists notifications_admin_all on public.notifications;
create policy notifications_admin_all on public.notifications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs
  for select to authenticated using (public.is_admin());
-- Audit rows are inserted only by SECURITY DEFINER RPCs and are immutable.

drop policy if exists disputes_scoped_read on public.disputes;
create policy disputes_scoped_read on public.disputes
  for select to authenticated using (
    opened_by = public.current_profile_id()
    or exists (
      select 1 from public.orders o
       where o.id = disputes.order_id
         and (
           o.student_id = public.current_profile_id()
           or public.has_vendor_capability(o.vendor_id, 'orders')
         )
    )
    or public.is_admin()
  );
drop policy if exists disputes_student_insert on public.disputes;
create policy disputes_student_insert on public.disputes
  for insert to authenticated with check (
    status = 'OPEN'
    and opened_by = public.current_profile_id()
    and public.is_student()
    and exists (
      select 1 from public.orders o
       where o.id = disputes.order_id
         and o.student_id = public.current_profile_id()
    )
  );
drop policy if exists disputes_admin_all on public.disputes;
create policy disputes_admin_all on public.disputes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists idempotency_own_read on public.idempotency_keys;
create policy idempotency_own_read on public.idempotency_keys
  for select to authenticated using (user_id = public.current_profile_id());
drop policy if exists idempotency_admin_read on public.idempotency_keys;
create policy idempotency_admin_read on public.idempotency_keys
  for select to authenticated using (public.is_admin());

-- -----------------------------------------------------------------------------
-- Safe snapshot view (RLS applies to the invoking user via security_invoker).
-- Deliberately omits otp.code and rider.phone; use the scoped RPCs in 0003.
-- -----------------------------------------------------------------------------

drop view if exists public.order_snapshots;
create view public.order_snapshots with (security_invoker = true) as
select
  o.id,
  o.code,
  o.student_id,
  o.vendor_id,
  o.status,
  o.subtotal_paise,
  o.delivery_fee_paise,
  o.discount_paise,
  o.total_paise,
  o.location_id,
  o.handoff_point_id,
  o.delivery_instructions,
  o.payment_method,
  o.prep_minutes,
  o.assignment_id,
  o.cancellation_reason,
  o.created_at,
  o.updated_at,
  jsonb_build_object(
    'earliest', o.eta_earliest,
    'latest', o.eta_latest,
    'updatedAt', o.eta_updated_at,
    'basis', to_jsonb(o.eta_basis),
    'estimateMinutes', o.eta_estimate_minutes
  ) as eta,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', oi.id,
             'menuItemId', oi.menu_item_id,
             'name', oi.name,
             'quantity', oi.quantity,
             'unitPricePaise', oi.unit_price_paise,
             'options', oi.options,
             'instructions', oi.instructions,
             'image', oi.image,
             'lineTotalPaise', oi.line_total_paise
           ) order by oi.created_at, oi.id)
      from public.order_items oi where oi.order_id = o.id
  ), '[]'::jsonb) as items,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', e.id,
             'from', e.from_status,
             'to', e.to_status,
             'actorId', e.actor_id,
             'actorLabel', e.actor_label,
             'at', e.at,
             'note', e.note
           ) order by e.at, e.id)
      from public.order_status_events e where e.order_id = o.id
  ), '[]'::jsonb) as events,
  (select jsonb_build_object(
            'id', p.id,
            'method', p.method,
            'status', p.status,
            'note', p.note,
            'verifiedBy', p.verified_by,
            'verifiedAt', p.verified_at
          )
     from public.payments p where p.order_id = o.id
  ) as payment,
  jsonb_build_object(
    'used', d.used,
    'attempts', d.attempts,
    'maxAttempts', d.max_attempts
    -- 'code' is intentionally NOT selected.
  ) as otp_status
from public.orders o
left join public.delivery_otps d on d.order_id = o.id;

grant select on public.order_snapshots to authenticated;
revoke all on public.order_snapshots from anon;

commit;

comment on table public.delivery_otps is
  'OTP codes. No rider SELECT policy; only get_my_order_otp() may disclose to the owning student. Never return code from rider RPCs.';
comment on view public.order_snapshots is
  'RLS-invoking safe order snapshot. Omits OTP code and rider phone; use scoped RPCs for those.';
