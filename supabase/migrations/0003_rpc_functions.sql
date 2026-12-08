-- =============================================================================
-- QueueLess / 0003_rpc_functions.sql
-- =============================================================================
-- WARNING: NOT APPLIED OR TESTED AGAINST A LIVE SUPABASE PROJECT.
-- The Supabase SERVICE ROLE KEY bypasses RLS and is SERVER-ONLY. Never ship it
-- to a client. All mutating RPCs are SECURITY DEFINER with a pinned search_path
-- and perform their own explicit authorization checks.
--
-- Every RPC sets the transaction-local flag ql.internal = '1' so the protected
-- field triggers in 0002 allow state changes made through these controlled
-- paths. Direct client UPDATEs remain blocked by those triggers.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Internal plumbing (not executable by clients)
-- -----------------------------------------------------------------------------

create or replace function public.set_internal()
returns void language plpgsql
set search_path = public, pg_temp
as $$ begin perform set_config('ql.internal', '1', true); end; $$;

create or replace function public.clear_internal()
returns void language plpgsql
set search_path = public, pg_temp
as $$ begin perform set_config('ql.internal', '', true); end; $$;

create or replace function public.write_audit(
  p_actor_id text, p_actor_label text, p_action text,
  p_entity text, p_entity_id text, p_metadata jsonb default '{}'::jsonb
)
returns void language plpgsql
security definer set search_path = public, pg_temp
as $$
begin
  insert into public.audit_logs (actor_id, actor_label, action, entity, entity_id, metadata)
  values (p_actor_id, p_actor_label, p_action, p_entity, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

create or replace function public.write_notification(
  p_user_id text, p_title text, p_body text, p_order_id text default null
)
returns void language plpgsql
security definer set search_path = public, pg_temp
as $$
begin
  insert into public.notifications (id, user_id, title, body, order_id)
  values (public.new_id('n'), p_user_id, p_title, p_body, p_order_id);
end;
$$;

-- Deterministic ETA port of lib/eta.ts (same formula and basis strings).
create or replace function public.refresh_order_eta(p_order_id text)
returns void language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_travel integer;
  v_queue integer;
  v_rider text;
  v_estimate integer;
  v_spread integer;
  v_now timestamptz := now();
  v_basis text[];
begin
  perform public.set_internal();
  select * into v_order from public.orders where id = p_order_id;
  if not found then return; end if;
  if v_order.status in ('DELIVERED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED') then
    return;
  end if;
  select * into v_vendor from public.vendors where id = v_order.vendor_id;
  if not found then return; end if;

  select travel_minutes_from_vendor into v_travel
    from public.campus_locations where id = v_order.location_id;
  v_travel := coalesce(v_travel, 10);

  select count(*)::integer into v_queue
    from public.orders
   where vendor_id = v_order.vendor_id
     and id <> v_order.id
     and status in ('PLACED', 'ACCEPTED', 'PREPARING');

  select status into v_rider
    from public.delivery_assignments
   where id = v_order.assignment_id and status <> 'DECLINED';

  v_estimate := greatest(
    10,
    v_order.prep_minutes
    + least(v_queue, 6) * 4
    + v_travel
    + case when v_rider = 'OFFERED' then 8 when v_rider = 'ACCEPTED' then 3 else 0 end
  );
  v_spread := greatest(5, round(v_estimate::numeric * 0.15, 0)::integer);
  v_basis := array[
    'Vendor prep estimate: ' || v_order.prep_minutes || ' min',
    case when v_queue > 0
      then 'Queue ahead: ' || least(v_queue, 6) || ' orders'
      else 'No queue delay detected' end,
    'Campus travel estimate: ' || v_travel || ' min'
  ];
  if v_rider in ('OFFERED', 'ACCEPTED') then
    v_basis := v_basis || ('Rider state: ' || lower(v_rider));
  end if;

  update public.orders
     set eta_earliest = v_now + make_interval(mins => v_estimate - v_spread),
         eta_latest = v_now + make_interval(mins => v_estimate + v_spread),
         eta_updated_at = v_now,
         eta_basis = v_basis,
         eta_estimate_minutes = v_estimate
   where id = p_order_id;

  insert into public.eta_windows
    (order_id, earliest, latest, updated_at, basis, estimate_minutes, recomputed_by)
  values
    (p_order_id,
     v_now + make_interval(mins => v_estimate - v_spread),
     v_now + make_interval(mins => v_estimate + v_spread),
     v_now, v_basis, v_estimate, public.current_profile_id());
end;
$$;

create or replace function public.notify_vendor_owners(
  p_vendor_id text, p_title text, p_body text, p_order_id text
)
returns void language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_owner record;
begin
  for v_owner in
    select p.id from public.vendor_memberships m
      join public.profiles p on p.id = m.user_id
     where m.vendor_id = p_vendor_id and m.active and m.role in ('owner', 'manager')
  loop
    perform public.write_notification(v_owner.id, p_title, p_body, p_order_id);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- create_order: atomic, idempotent checkout of a single-vendor cart
-- -----------------------------------------------------------------------------

create or replace function public.create_order(
  p_idempotency_key text,
  p_location_id text,
  p_handoff_point_id text,
  p_payment_method text,
  p_instructions text default ''
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text;
  v_role text;
  v_existing text;
  v_ttl integer;
  v_dummy integer;
  v_location public.campus_locations%rowtype;
  v_handoff public.handoff_points%rowtype;
  v_vendor public.vendors%rowtype;
  v_vendor_id text;
  v_item_count integer;
  v_vendor_count integer;
  v_ci record;
  v_item public.menu_items%rowtype;
  v_ist_minute integer;
  v_group record;
  v_required_min integer;
  v_selected text[];
  v_opt_id text;
  v_opt_label text;
  v_opt_price bigint;
  v_options jsonb;
  v_unit bigint;
  v_line bigint;
  v_snapshot jsonb := '[]'::jsonb;
  v_oi record;
  v_subtotal bigint := 0;
  v_fee bigint;
  v_total bigint;
  v_prep integer := 0;
  v_queue integer;
  v_estimate integer;
  v_spread integer;
  v_now timestamptz := now();
  v_order_id text;
  v_code text;
  v_otp text;
  v_owner record;
begin
  perform public.set_internal();
  v_user := public.current_profile_id();
  v_role := public.current_profile_role();
  if v_user is null or v_role is distinct from 'student' then
    raise exception 'Student access required.' using errcode = '42501';
  end if;
  if p_idempotency_key is null
     or char_length(p_idempotency_key) not between 8 and 120 then
    raise exception 'Invalid idempotency key.' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'upi') then
    raise exception 'Invalid payment method.' using errcode = '22023';
  end if;
  p_instructions := coalesce(p_instructions, '');
  if char_length(p_instructions) > 240 then
    raise exception 'Delivery instructions are too long.' using errcode = '22023';
  end if;

  -- Serialize concurrent retries of the same key for the same student.
  perform pg_advisory_xact_lock(hashtext(v_user || ':' || p_idempotency_key)::bigint);

  select order_idempotency_ttl_minutes into v_ttl
    from public.platform_settings limit 1;
  v_ttl := coalesce(v_ttl, 30);

  select k.order_id into v_existing
    from public.idempotency_keys k
   where k.user_id = v_user
     and k.idempotency_key = p_idempotency_key
     and k.created_at > v_now - (v_ttl || ' minutes')::interval;
  if found then
    if exists (select 1 from public.orders o
                where o.id = v_existing and o.student_id = v_user) then
      perform public.clear_internal();
      return v_existing;
    end if;
    delete from public.idempotency_keys
     where user_id = v_user and idempotency_key = p_idempotency_key;
  end if;

  select * into v_location
    from public.campus_locations where id = p_location_id and active;
  if not found then
    raise exception 'That delivery location is not currently supported.' using errcode = '22023';
  end if;
  select * into v_handoff
    from public.handoff_points
   where id = p_handoff_point_id and location_id = p_location_id and active;
  if not found then
    raise exception 'Choose a valid handoff point for this location.' using errcode = '22023';
  end if;

  perform 1 from public.cart_items where cart_user_id = v_user for update;
  select count(*)::integer into v_item_count
    from public.cart_items where cart_user_id = v_user;
  select count(distinct vendor_id)::integer into v_vendor_count
    from public.cart_items where cart_user_id = v_user;
  if v_item_count = 0 then
    raise exception 'Your cart is empty.' using errcode = '22023';
  end if;
  if v_vendor_count > 1 then
    raise exception 'A checkout can contain items from only one vendor.' using errcode = '23514';
  end if;
  select distinct vendor_id into v_vendor_id
    from public.cart_items where cart_user_id = v_user limit 1;

  select * into v_vendor from public.vendors where id = v_vendor_id for update;
  if not found then
    raise exception 'Vendor not found.' using errcode = 'P0002';
  end if;
  if not public.vendor_is_open_now(v_vendor.id) then
    raise exception '% is closed or paused right now.', v_vendor.name using errcode = '23514';
  end if;
  if not public.vendor_can_deliver_to(v_vendor.id, v_location.id) then
    raise exception '% is not delivering to % in the current window.',
      v_vendor.name, v_location.name using errcode = '23514';
  end if;
  if not (v_vendor.payment_methods @> array[p_payment_method]::text[]) then
    raise exception '% does not support that payment method.', v_vendor.name using errcode = '22023';
  end if;

  select count(*)::integer into v_queue
    from public.orders
   where vendor_id = v_vendor.id and status in ('PLACED', 'ACCEPTED', 'PREPARING');
  if v_queue >= v_vendor.capacity then
    raise exception '% kitchen is at capacity. Try again shortly.', v_vendor.name
      using errcode = '23514';
  end if;

  -- Revalidate every cart line and snapshot current prices/options.
  for v_ci in
    select * from public.cart_items where cart_user_id = v_user order by created_at, id
  loop
    select * into v_item from public.menu_items where id = v_ci.item_id;
    if not found then
      raise exception 'An item in your cart is no longer on the menu.' using errcode = 'P0002';
    end if;
    if v_item.vendor_id <> v_ci.vendor_id then
      raise exception '% no longer belongs to this vendor.', v_item.name using errcode = '23514';
    end if;
    if not v_item.available then
      raise exception '% is sold out. Remove it to continue.', v_item.name using errcode = '23514';
    end if;
    if v_item.available_from_minute is not null and v_item.available_to_minute is not null then
      v_ist_minute := extract(hour from (v_now at time zone 'Asia/Kolkata'))::integer * 60
                      + extract(minute from (v_now at time zone 'Asia/Kolkata'))::integer;
      if v_item.available_to_minute > v_item.available_from_minute then
        if v_ist_minute < v_item.available_from_minute or v_ist_minute >= v_item.available_to_minute then
          raise exception '% is outside its serving window. Remove it to continue.', v_item.name
            using errcode = '23514';
        end if;
      elsif v_ist_minute < v_item.available_from_minute and v_ist_minute >= v_item.available_to_minute then
        raise exception '% is outside its serving window. Remove it to continue.', v_item.name
          using errcode = '23514';
      end if;
    end if;
    if v_ci.quantity not between 1 and 20 then
      raise exception 'Choose a valid quantity for %.', v_item.name using errcode = '22023';
    end if;
    if char_length(coalesce(v_ci.instructions, '')) > 240 then
      raise exception 'Instructions for % are too long.', v_item.name using errcode = '22023';
    end if;

    if jsonb_typeof(v_ci.selections) <> 'array'
       or jsonb_array_length(v_ci.selections) > 20
       or exists (
         select 1 from jsonb_array_elements(v_ci.selections) s
          where jsonb_typeof(s->'optionIds') = 'array'
            and jsonb_array_length(s->'optionIds') > 8
       ) then
      raise exception 'Invalid selections for %.', v_item.name using errcode = '22023';
    end if;

    v_unit := v_item.price_paise;
    v_options := '[]'::jsonb;
    for v_group in
      select * from public.option_groups
       where menu_item_id = v_item.id order by sort_order, id
    loop
      v_selected := array(
        select distinct opt_id
          from jsonb_array_elements(v_ci.selections) as s
          cross join lateral jsonb_array_elements_text(
            case when jsonb_typeof(s->'optionIds') = 'array'
                 then s->'optionIds' else '[]'::jsonb end
          ) as opt_id
         where s->>'groupId' = v_group.id
      );
      v_selected := coalesce(v_selected, '{}'::text[]);
      -- Mirrors validateSelections(): a required group needs at least 1 even
      -- if min is misconfigured as 0.
      v_required_min := case when v_group.required then greatest(1, v_group.min)
                             else v_group.min end;
      if coalesce(array_length(v_selected, 1), 0) < v_required_min then
        raise exception 'Choose at least % options for %.', v_required_min, v_group.name
          using errcode = '22023';
      end if;
      if array_length(v_selected, 1) > v_group.max then
        raise exception 'Choose no more than % options for %.', v_group.max, v_group.name
          using errcode = '22023';
      end if;
      if v_group.type = 'single' and array_length(v_selected, 1) > 1 then
        raise exception 'Choose only one option for %.', v_group.name using errcode = '22023';
      end if;

      foreach v_opt_id in array v_selected loop
        select o.label, o.price_paise into v_opt_label, v_opt_price
          from public.item_options o
         where o.id = v_opt_id and o.group_id = v_group.id and o.available;
        if not found then
          raise exception 'An option selected for % is no longer available.', v_group.name
            using errcode = '23514';
        end if;
        v_options := v_options || jsonb_build_object(
          'groupName', v_group.name,
          'optionLabel', v_opt_label,
          'pricePaise', v_opt_price
        );
        v_unit := v_unit + v_opt_price;
      end loop;
    end loop;

    v_line := v_unit * v_ci.quantity;
    v_subtotal := v_subtotal + v_line;
    v_prep := greatest(v_prep, v_item.prep_minutes);
    v_snapshot := v_snapshot || jsonb_build_object(
      'id', public.new_id('oi'),
      'menuItemId', v_item.id,
      'name', v_item.name,
      'quantity', v_ci.quantity,
      'unitPricePaise', v_unit,
      'options', v_options,
      'instructions', nullif(v_ci.instructions, ''),
      'image', v_item.image,
      'lineTotalPaise', v_line
    );
  end loop;

  if v_subtotal < v_vendor.min_order_paise then
    raise exception 'Minimum order for % is % paise.', v_vendor.name, v_vendor.min_order_paise
      using errcode = '23514';
  end if;
  v_fee := v_vendor.delivery_fee_paise + v_location.extra_delivery_fee_paise;
  v_total := greatest(0::bigint, v_subtotal + v_fee); -- no promotions in this release

  v_order_id := public.new_id('o');
  v_code := lpad((floor(random() * 900000) + 100000)::integer::text, 6, '0');
  v_otp := lpad((floor(random() * 900000) + 100000)::integer::text, 6, '0');
  v_estimate := greatest(10, v_vendor.prep_time_minutes + least(v_queue, 6) * 4
                              + v_location.travel_minutes_from_vendor);
  v_spread := greatest(5, round(v_estimate::numeric * 0.15, 0)::integer);

  insert into public.orders (
    id, code, student_id, vendor_id, status,
    subtotal_paise, delivery_fee_paise, discount_paise, total_paise,
    location_id, handoff_point_id, delivery_instructions, payment_method,
    prep_minutes, eta_earliest, eta_latest, eta_updated_at, eta_basis,
    eta_estimate_minutes, is_demo, created_at, updated_at
  ) values (
    v_order_id, v_code, v_user, v_vendor.id, 'PLACED',
    v_subtotal, v_fee, 0, v_total,
    v_location.id, v_handoff.id, p_instructions, p_payment_method,
    greatest(v_vendor.prep_time_minutes, v_prep),
    v_now + make_interval(mins => v_estimate - v_spread),
    v_now + make_interval(mins => v_estimate + v_spread),
    v_now,
    array[
      'Vendor prep estimate: ' || v_vendor.prep_time_minutes || ' min',
      case when v_queue > 0 then 'Queue ahead: ' || least(v_queue, 6) || ' orders'
           else 'No queue delay detected' end,
      'Campus travel estimate: ' || v_location.travel_minutes_from_vendor || ' min'
    ],
    v_estimate, v_vendor.is_demo, v_now, v_now
  );

  for v_oi in select elem from jsonb_array_elements(v_snapshot) as elem loop
    insert into public.order_items (
      id, order_id, menu_item_id, name, quantity, unit_price_paise,
      options, instructions, image, line_total_paise
    ) values (
      v_oi.elem->>'id', v_order_id, v_oi.elem->>'menuItemId',
      v_oi.elem->>'name', (v_oi.elem->>'quantity')::integer,
      (v_oi.elem->>'unitPricePaise')::bigint, v_oi.elem->'options',
      nullif(v_oi.elem->>'instructions', ''), v_oi.elem->>'image',
      (v_oi.elem->>'lineTotalPaise')::bigint
    );
  end loop;

  insert into public.payments (id, order_id, method, status, note)
  values (
    public.new_id('pay'), v_order_id, p_payment_method, 'PENDING_VERIFICATION',
    case
      when p_payment_method = 'cash'
        then 'Cash at handoff. Payment is settled directly with the vendor; QueueLess does not collect it.'
      else 'UPI at handoff, paid directly to the vendor. QueueLess does not process or confirm this payment.'
    end
  );

  insert into public.order_status_events
    (id, order_id, from_status, to_status, actor_id, actor_label, at)
  values (public.new_id('oe'), v_order_id, null, 'PLACED', v_user, 'Customer', v_now);

  insert into public.delivery_otps (id, order_id, code, attempts, max_attempts, used)
  values (public.new_id('otp'), v_order_id, v_otp, 0, 5, false);

  insert into public.eta_windows
    (order_id, earliest, latest, updated_at, basis, estimate_minutes, recomputed_by)
  values (
    v_order_id,
    v_now + make_interval(mins => v_estimate - v_spread),
    v_now + make_interval(mins => v_estimate + v_spread),
    v_now,
    array[
      'Vendor prep estimate: ' || v_vendor.prep_time_minutes || ' min',
      case when v_queue > 0 then 'Queue ahead: ' || least(v_queue, 6) || ' orders'
           else 'No queue delay detected' end,
      'Campus travel estimate: ' || v_location.travel_minutes_from_vendor || ' min'
    ],
    v_estimate, v_user
  );

  insert into public.idempotency_keys (user_id, idempotency_key, order_id, created_at)
  values (v_user, p_idempotency_key, v_order_id, v_now);

  perform public.write_notification(
    v_user, 'Order placed',
    'Your ' || v_vendor.name || ' order ' || v_code || ' is waiting for the vendor to accept.',
    v_order_id
  );
  perform public.notify_vendor_owners(
    v_vendor.id, 'New incoming order',
    'A new order ' || v_code || ' was placed.', v_order_id
  );
  perform public.write_audit(
    v_user,
    coalesce((select name from public.profiles where id = v_user), 'Customer'),
    'ORDER_CREATED', 'order', v_order_id,
    jsonb_build_object('vendorId', v_vendor.id, 'totalPaise', v_total)
  );

  delete from public.cart_items where cart_user_id = v_user;
  perform public.clear_internal();
  return v_order_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- transition_order: state machine enforced transition + immutable event
-- -----------------------------------------------------------------------------

create or replace function public.transition_order(
  p_order_id text,
  p_to_status text,
  p_note text default null,
  p_prep_minutes integer default null
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text;
  v_role text;
  v_order public.orders%rowtype;
  v_actor text;
  v_label text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.set_internal();
  v_user := public.current_profile_id();
  v_role := public.current_profile_role();
  if v_user is null then
    raise exception 'Please sign in to continue.' using errcode = '42501';
  end if;
  if p_to_status is null or p_to_status not in (
    'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP',
    'ON_THE_WAY', 'ARRIVED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'DELIVERY_FAILED'
  ) then
    raise exception 'Invalid target status.' using errcode = '22023';
  end if;
  -- Completion is only valid with an OTP through rider_complete().
  if p_to_status = 'DELIVERED' then
    raise exception 'Deliveries must be completed with the handoff code via rider_complete().'
      using errcode = '42501';
  end if;
  if p_prep_minutes is not null and p_prep_minutes not between 5 and 180 then
    raise exception 'Preparation time must be between 5 and 180 minutes.' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  if v_role = 'student' and v_order.student_id = v_user then
    v_actor := 'student';
    v_label := 'Customer';
  elsif v_role = 'vendor_staff'
        and public.has_vendor_capability(v_order.vendor_id, 'orders') then
    v_actor := 'vendor';
    v_label := coalesce((select name from public.vendors where id = v_order.vendor_id), 'Vendor')
               || ' team';
  elsif v_role = 'rider' and public.is_assigned_rider(p_order_id) then
    v_actor := 'rider';
    v_label := 'Delivery partner';
  elsif v_role = 'admin' then
    if public.can_transition(v_order.status, p_to_status, 'vendor') then
      v_actor := 'vendor';
      v_label := coalesce((select name from public.vendors where id = v_order.vendor_id), 'Vendor')
                 || ' team';
    elsif public.can_transition(v_order.status, p_to_status, 'student') then
      v_actor := 'student';
      v_label := 'Customer';
    end if;
  end if;

  if v_actor is null then
    raise exception 'You cannot change this order.' using errcode = '42501';
  end if;
  if not public.can_transition(v_order.status, p_to_status, v_actor) then
    raise exception 'That status change is not allowed from %.', v_order.status
      using errcode = '23514';
  end if;
  if p_to_status = 'REJECTED' and v_note is null then
    raise exception 'Please provide a rejection reason.' using errcode = '22023';
  end if;

  update public.orders
     set status = p_to_status,
         prep_minutes = coalesce(p_prep_minutes, prep_minutes),
         cancellation_reason = case
           when p_to_status = 'CANCELLED'
             then coalesce(v_note, 'Cancelled by customer')
           else cancellation_reason end
   where id = p_order_id;

  insert into public.order_status_events
    (id, order_id, from_status, to_status, actor_id, actor_label, at, note)
  values (
    public.new_id('oe'), p_order_id, v_order.status, p_to_status,
    v_user, v_label, now(), v_note
  );

  perform public.write_notification(
    v_order.student_id,
    'Order ' || v_order.code || ' updated',
    v_label || ': ' || lower(replace(p_to_status, '_', ' ')) || '.',
    p_order_id
  );
  perform public.write_audit(
    v_user, v_label, 'ORDER_STATUS_CHANGED', 'order', p_order_id,
    jsonb_build_object('to', p_to_status)
  );
  perform public.refresh_order_eta(p_order_id);
  perform public.clear_internal();
  return p_order_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Assignment acceptance by the vendor-owned rider
-- -----------------------------------------------------------------------------

create or replace function public.respond_assignment(
  p_assignment_id text,
  p_accept boolean
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_rider_id text := public.current_rider_id();
  v_assignment public.delivery_assignments%rowtype;
  v_order public.orders%rowtype;
  v_rider public.riders%rowtype;
  v_vendor_name text;
begin
  perform public.set_internal();
  if public.current_profile_role() is distinct from 'rider' or v_rider_id is null then
    raise exception 'Rider access required.' using errcode = '42501';
  end if;
  select * into v_assignment
    from public.delivery_assignments where id = p_assignment_id for update;
  if not found then
    raise exception 'Assignment not found.' using errcode = 'P0002';
  end if;
  if v_assignment.rider_id <> v_rider_id then
    raise exception 'This delivery is not assigned to you.' using errcode = '42501';
  end if;
  select * into v_rider from public.riders where id = v_rider_id;
  if v_rider.vendor_id <> v_assignment.vendor_id or not v_rider.approval_status = 'APPROVED' then
    raise exception 'This delivery does not belong to your vendor.' using errcode = '42501';
  end if;
  if v_assignment.status <> 'OFFERED' then
    raise exception 'This offer has already been answered.' using errcode = '23514';
  end if;
  select * into v_order from public.orders where id = v_assignment.order_id;
  select name into v_vendor_name from public.vendors where id = v_assignment.vendor_id;

  if p_accept then
    update public.delivery_assignments
       set status = 'ACCEPTED', accepted_at = now()
     where id = p_assignment_id;
  else
    update public.delivery_assignments
       set status = 'DECLINED', decline_reason = 'Declined by rider'
     where id = p_assignment_id;
    update public.orders
       set assignment_id = null
     where id = v_assignment.order_id and assignment_id = p_assignment_id;
  end if;

  perform public.refresh_order_eta(v_assignment.order_id);
  perform public.notify_vendor_owners(
    v_assignment.vendor_id,
    case when p_accept then 'Rider accepted an assignment' else 'Rider declined an assignment' end,
    'Order ' || v_order.code || ' from ' || coalesce(v_vendor_name, 'a vendor') || '.',
    v_order.id
  );
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Rider'),
    case when p_accept then 'RIDER_ACCEPTED' else 'RIDER_DECLINED' end,
    'assignment', p_assignment_id
  );
  perform public.clear_internal();
  return p_assignment_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Rider progress: only for the assigned rider; state machine enforced
-- -----------------------------------------------------------------------------

create or replace function public.rider_progress(
  p_order_id text,
  p_status text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_rider_id text := public.current_rider_id();
  v_order public.orders%rowtype;
  v_assignment public.delivery_assignments%rowtype;
  v_rider public.riders%rowtype;
  v_event_note text;
begin
  perform public.set_internal();
  if public.current_profile_role() is distinct from 'rider' or v_rider_id is null then
    raise exception 'Rider access required.' using errcode = '42501';
  end if;
  if p_status not in ('PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERY_FAILED') then
    raise exception 'Unsupported rider progress status.' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  select * into v_assignment
    from public.delivery_assignments
   where id = v_order.assignment_id
     and rider_id = v_rider_id
     and status <> 'DECLINED'
   for update;
  if not found then
    raise exception 'This delivery is not assigned to you.' using errcode = '42501';
  end if;
  select * into v_rider from public.riders where id = v_rider_id;
  if v_rider.vendor_id <> v_assignment.vendor_id then
    raise exception 'This delivery does not belong to your vendor.' using errcode = '42501';
  end if;
  if not public.can_transition(v_order.status, p_status, 'rider') then
    raise exception 'That status change is not allowed from %.', v_order.status
      using errcode = '23514';
  end if;

  v_event_note := case
    when p_status = 'PICKED_UP' then 'Food collected from vendor'
    when p_status = 'ARRIVED' then 'At the approved handoff point'
    when p_status = 'DELIVERY_FAILED' then 'Reported by delivery partner'
    else null end;

  update public.orders set status = p_status where id = p_order_id;
  update public.delivery_assignments
     set status = p_status,
         picked_up_at = case when p_status = 'PICKED_UP' then now() else picked_up_at end
   where id = v_assignment.id;

  insert into public.order_status_events
    (id, order_id, from_status, to_status, actor_id, actor_label, at, note)
  values (
    public.new_id('oe'), p_order_id, v_order.status, p_status,
    v_user, 'Delivery partner', now(), v_event_note
  );
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Rider'),
    case when p_status = 'DELIVERY_FAILED' then 'DELIVERY_FAILED' else 'DELIVERY_PROGRESS' end,
    'order', p_order_id, jsonb_build_object('to', p_status)
  );
  perform public.write_notification(
    v_order.student_id, 'Order ' || v_order.code || ' updated',
    'Delivery partner: ' || lower(replace(p_status, '_', ' ')) || '.', p_order_id
  );

  if p_status = 'DELIVERY_FAILED' then
    insert into public.disputes (id, order_id, opened_by, reason, status)
    values (
      public.new_id('d'), p_order_id, v_user,
      'Delivery reported as failed by the assigned rider.', 'OPEN'
    );
    perform public.notify_vendor_owners(
      v_order.vendor_id, 'Delivery failed',
      'Order ' || v_order.code || ' was reported as failed.', p_order_id
    );
  end if;

  perform public.refresh_order_eta(p_order_id);
  perform public.clear_internal();
  return p_order_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Rider completion with OTP. Returns a JSON result with attempt counts;
-- the code is NEVER part of the result and is never selectable by riders.
-- -----------------------------------------------------------------------------

create or replace function public.rider_complete(
  p_order_id text,
  p_otp text
)
returns jsonb
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_rider_id text := public.current_rider_id();
  v_order public.orders%rowtype;
  v_assignment public.delivery_assignments%rowtype;
  v_rider public.riders%rowtype;
  v_otp public.delivery_otps%rowtype;
  v_attempts integer;
  v_remaining integer;
begin
  perform public.set_internal();
  if public.current_profile_role() is distinct from 'rider' or v_rider_id is null then
    raise exception 'Rider access required.' using errcode = '42501';
  end if;
  if p_otp is null or p_otp !~ '^[0-9]{6}$' then
    raise exception 'Enter the 6-digit code.' using errcode = '22023';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  select * into v_assignment
    from public.delivery_assignments
   where id = v_order.assignment_id
     and rider_id = v_rider_id
     and status <> 'DECLINED'
   for update;
  if not found then
    raise exception 'This delivery is not assigned to you.' using errcode = '42501';
  end if;
  select * into v_rider from public.riders where id = v_rider_id;
  if v_rider.vendor_id <> v_assignment.vendor_id then
    raise exception 'This delivery does not belong to your vendor.' using errcode = '42501';
  end if;
  if v_order.status <> 'ARRIVED' then
    raise exception 'Mark arrival at the handoff point before completing delivery.'
      using errcode = '23514';
  end if;

  select * into v_otp from public.delivery_otps where order_id = p_order_id for update;
  if not found then
    raise exception 'No delivery code is on file for this order.' using errcode = 'P0002';
  end if;
  if v_otp.used or v_otp.attempts >= v_otp.max_attempts then
    raise exception 'This verification code is no longer usable. Ask the customer to contact support.'
      using errcode = '23514';
  end if;

  if p_otp <> v_otp.code then
    -- Increment persists: the function RETURNS an error result instead of
    -- raising, so the caller's transaction commits the attempt counter.
    v_attempts := v_otp.attempts + 1;
    update public.delivery_otps set attempts = v_attempts where id = v_otp.id;
    perform public.write_audit(
      v_user, coalesce((select name from public.profiles where id = v_user), 'Rider'),
      'DELIVERY_OTP_FAILED', 'order', p_order_id
    );
    v_remaining := v_otp.max_attempts - v_attempts;
    perform public.clear_internal();
    return jsonb_build_object(
      'ok', false,
      'attempts', v_attempts,
      'maxAttempts', v_otp.max_attempts,
      'message', 'Incorrect code. ' || v_remaining || ' attempt'
                 || case when v_remaining = 1 then '' else 's' end || ' remaining.'
    );
  end if;

  update public.delivery_otps set used = true where id = v_otp.id;
  update public.delivery_assignments
     set status = 'COMPLETED', completed_at = now()
   where id = v_assignment.id;

  update public.orders set status = 'DELIVERED' where id = p_order_id;
  insert into public.order_status_events
    (id, order_id, from_status, to_status, actor_id, actor_label, at, note)
  values (
    public.new_id('oe'), p_order_id, 'ARRIVED', 'DELIVERED',
    v_user, 'Delivery partner', now(), 'Handoff verified with delivery code'
  );
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Rider'),
    'DELIVERY_COMPLETED', 'order', p_order_id
  );
  perform public.write_notification(
    v_order.student_id, 'Order ' || v_order.code || ' delivered',
    'Your handoff code was verified and the order is delivered.', p_order_id
  );
  perform public.clear_internal();
  -- Intentionally no 'code' (or any OTP material) in the response.
  return jsonb_build_object('ok', true, 'orderId', p_order_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin operations
-- -----------------------------------------------------------------------------

create or replace function public.admin_set_vendor_status(
  p_vendor_id text,
  p_approval_status text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_name text;
begin
  perform public.set_internal();
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_approval_status not in ('PENDING', 'APPROVED', 'SUSPENDED') then
    raise exception 'Invalid approval status.' using errcode = '22023';
  end if;
  update public.vendors set approval_status = p_approval_status
   where id = p_vendor_id returning name into v_name;
  if not found then
    raise exception 'Vendor not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Admin'),
    'VENDOR_STATUS_CHANGED', 'vendor', p_vendor_id,
    jsonb_build_object('approvalStatus', p_approval_status)
  );
  perform public.clear_internal();
  return p_vendor_id;
end;
$$;

create or replace function public.admin_set_rider_status(
  p_rider_id text,
  p_approval_status text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
begin
  perform public.set_internal();
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_approval_status not in ('PENDING', 'APPROVED', 'SUSPENDED') then
    raise exception 'Invalid approval status.' using errcode = '22023';
  end if;
  update public.riders set approval_status = p_approval_status where id = p_rider_id;
  if not found then
    raise exception 'Rider not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Admin'),
    'RIDER_STATUS_CHANGED', 'rider', p_rider_id,
    jsonb_build_object('approvalStatus', p_approval_status)
  );
  perform public.clear_internal();
  return p_rider_id;
end;
$$;

create or replace function public.resolve_dispute(
  p_dispute_id text,
  p_resolution text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
begin
  perform public.set_internal();
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_resolution, '')), '') is null then
    raise exception 'Provide a resolution note.' using errcode = '22023';
  end if;
  update public.disputes
     set status = 'RESOLVED',
         resolution = btrim(p_resolution),
         resolved_at = now()
   where id = p_dispute_id and status = 'OPEN';
  if not found then
    raise exception 'Open dispute not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Admin'),
    'DISPUTE_RESOLVED', 'dispute', p_dispute_id
  );
  perform public.clear_internal();
  return p_dispute_id;
end;
$$;

create or replace function public.save_location(
  p_id text,
  p_name text,
  p_kind text,
  p_travel_minutes integer,
  p_extra_fee_paise bigint,
  p_handoff_label text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_location_id text;
  v_handoff_id text;
  v_campus_id text;
  v_exists boolean;
begin
  perform public.set_internal();
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_name, '')), '') is null
     or nullif(btrim(coalesce(p_handoff_label, '')), '') is null then
    raise exception 'Enter a location and handoff point.' using errcode = '22023';
  end if;
  if p_kind not in ('hostel', 'academic', 'other') then
    raise exception 'Invalid location kind.' using errcode = '22023';
  end if;
  if p_travel_minutes is null or p_travel_minutes < 0
     or p_extra_fee_paise is null or p_extra_fee_paise < 0 then
    raise exception 'Invalid travel time or delivery fee.' using errcode = '22023';
  end if;

  select id into v_campus_id from public.campuses where active order by created_at, id limit 1;
  if v_campus_id is null then
    raise exception 'No active campus is configured.' using errcode = '23514';
  end if;

  v_location_id := nullif(btrim(coalesce(p_id, '')), '');
  select exists(select 1 from public.campus_locations where id = v_location_id) into v_exists;
  if not v_exists then
    v_location_id := public.new_id('loc');
    insert into public.campus_locations
      (id, campus_id, name, kind, active, travel_minutes_from_vendor, extra_delivery_fee_paise)
    values
      (v_location_id, v_campus_id, btrim(p_name), p_kind, true, p_travel_minutes, p_extra_fee_paise);
  else
    update public.campus_locations
       set name = btrim(p_name), kind = p_kind,
           travel_minutes_from_vendor = p_travel_minutes,
           extra_delivery_fee_paise = p_extra_fee_paise
     where id = v_location_id;
  end if;

  select id into v_handoff_id
    from public.handoff_points where location_id = v_location_id order by created_at, id limit 1;
  if v_handoff_id is null then
    insert into public.handoff_points (id, location_id, label, instructions, active)
    values (
      public.new_id('hp'), v_location_id, btrim(p_handoff_label),
      'Hand off outside the designated point; do not enter restricted areas.', true
    );
  else
    update public.handoff_points set label = btrim(p_handoff_label) where id = v_handoff_id;
  end if;

  -- A new campus location is offered by every vendor, mirroring the app's
  -- admin flow. No vendor records or partnerships are created here.
  update public.vendors
     set service_location_ids = service_location_ids || array[v_location_id]::text[]
   where not (service_location_ids @> array[v_location_id]::text[]);

  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Admin'),
    'LOCATION_SAVED', 'location', v_location_id
  );
  perform public.clear_internal();
  return v_location_id;
end;
$$;

create or replace function public.toggle_location(
  p_location_id text,
  p_active boolean
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
begin
  perform public.set_internal();
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  update public.campus_locations set active = p_active where id = p_location_id;
  if not found then
    raise exception 'Location not found.' using errcode = 'P0002';
  end if;
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Admin'),
    case when p_active then 'LOCATION_ENABLED' else 'LOCATION_DISABLED' end,
    'location', p_location_id
  );
  perform public.clear_internal();
  return p_location_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Supporting RPCs used by the existing application flows
-- -----------------------------------------------------------------------------

create or replace function public.assign_rider(
  p_order_id text,
  p_rider_id text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_order public.orders%rowtype;
  v_rider public.riders%rowtype;
  v_previous text;
  v_assignment_id text;
begin
  perform public.set_internal();
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if not public.has_vendor_capability(v_order.vendor_id, 'riders') then
    raise exception 'You cannot manage riders for this vendor.' using errcode = '42501';
  end if;
  if v_order.status not in ('ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP') then
    raise exception 'A rider can only be assigned after the vendor accepts the order.'
      using errcode = '23514';
  end if;
  select * into v_rider from public.riders where id = p_rider_id;
  if not found or v_rider.vendor_id <> v_order.vendor_id
     or not v_rider.active or v_rider.approval_status <> 'APPROVED' then
    raise exception 'Choose an active, approved rider from this vendor.' using errcode = '22023';
  end if;

  select id into v_previous
    from public.delivery_assignments
   where id = v_order.assignment_id
     and status in ('PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'COMPLETED');
  if v_previous is not null then
    raise exception 'This delivery is already in progress and cannot be reassigned.'
      using errcode = '23514';
  end if;
  update public.delivery_assignments
     set status = 'DECLINED', decline_reason = 'Reassigned by vendor'
   where id = v_order.assignment_id and status in ('OFFERED', 'ACCEPTED');

  v_assignment_id := public.new_id('da');
  insert into public.delivery_assignments
    (id, order_id, vendor_id, rider_id, status, created_at)
  values (v_assignment_id, p_order_id, v_order.vendor_id, p_rider_id, 'OFFERED', now());
  update public.orders set assignment_id = v_assignment_id where id = p_order_id;

  perform public.refresh_order_eta(p_order_id);
  perform public.write_notification(
    (select user_id from public.riders where id = p_rider_id),
    'New delivery offer',
    'Order ' || v_order.code || ' is ready for pickup.', p_order_id
  );
  perform public.write_notification(
    v_order.student_id, 'Rider assigned',
    'A delivery partner has been assigned to order ' || v_order.code || '.', p_order_id
  );
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Vendor'),
    'RIDER_ASSIGNED', 'order', p_order_id, jsonb_build_object('riderId', p_rider_id)
  );
  perform public.clear_internal();
  return v_assignment_id;
end;
$$;

create or replace function public.verify_payment(p_order_id text)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
begin
  perform public.set_internal();
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if not public.has_vendor_capability(v_order.vendor_id, 'finances') then
    raise exception 'Only vendor finance staff can verify payments.' using errcode = '42501';
  end if;
  select * into v_payment from public.payments where order_id = p_order_id for update;
  if v_payment.status <> 'PENDING_VERIFICATION' then
    raise exception 'Payment is already recorded.' using errcode = '23514';
  end if;
  update public.payments
     set status = 'PAID', verified_by = v_user, verified_at = now()
   where id = v_payment.id;
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Vendor'),
    'PAYMENT_VERIFIED', 'payment', v_payment.id, jsonb_build_object('orderId', p_order_id)
  );
  perform public.clear_internal();
  return v_payment.id;
end;
$$;

create or replace function public.open_dispute(
  p_order_id text,
  p_reason text
)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_order public.orders%rowtype;
  v_dispute_id text;
begin
  perform public.set_internal();
  if v_user is null then
    raise exception 'Please sign in to continue.' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.student_id <> v_user and not public.is_admin() then
    raise exception 'You can only report a problem with your own order.' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null
     or char_length(btrim(p_reason)) < 5 then
    raise exception 'Tell us what went wrong.' using errcode = '22023';
  end if;
  v_dispute_id := public.new_id('d');
  insert into public.disputes (id, order_id, opened_by, reason, status)
  values (v_dispute_id, p_order_id, v_user, btrim(p_reason), 'OPEN');
  perform public.write_notification(
    v_user, 'Support request opened',
    'We recorded your report for order ' || v_order.code || '.', p_order_id
  );
  perform public.write_audit(
    v_user, coalesce((select name from public.profiles where id = v_user), 'Customer'),
    'DISPUTE_OPENED', 'dispute', v_dispute_id
  );
  perform public.clear_internal();
  return v_dispute_id;
end;
$$;

create or replace function public.mark_notifications_read(p_ids text[] default null)
returns void
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
begin
  perform public.set_internal();
  if v_user is null then
    raise exception 'Please sign in to continue.' using errcode = '42501';
  end if;
  update public.notifications
     set read = true
   where user_id = v_user
     and read = false
     and (p_ids is null or id = any(p_ids));
  perform public.clear_internal();
end;
$$;

-- Student-scoped OTP disclosure. Riders can never call this successfully and
-- the code is never stored in a view or a realtime publication.
create or replace function public.get_my_order_otp(p_order_id text)
returns text
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_order public.orders%rowtype;
  v_code text;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if v_order.student_id <> v_user and not public.is_admin() then
    raise exception 'You cannot view this delivery code.' using errcode = '42501';
  end if;
  if v_order.status not in ('PICKED_UP', 'ON_THE_WAY', 'ARRIVED') then
    raise exception 'The delivery code is available after pickup.' using errcode = '23514';
  end if;
  select code into v_code
    from public.delivery_otps where order_id = p_order_id and not used;
  if not found then
    raise exception 'The delivery code is no longer active.' using errcode = '23514';
  end if;
  return v_code;
end;
$$;

-- Rider phone is exposed only to the student on an accepted assignment (and
-- to admins). Consent is respected; otherwise phone is null.
create or replace function public.get_assigned_rider_contact(p_order_id text)
returns table (rider_name text, rider_phone text)
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
begin
  if not exists (select 1 from public.orders o
                  where o.id = p_order_id and o.student_id = v_user)
     and not public.is_admin() then
    raise exception 'You cannot view this delivery contact.' using errcode = '42501';
  end if;
  return query
    select r.name,
           case when pr.contact_consent then r.phone else null end
      from public.orders o
      join public.delivery_assignments a
        on a.id = o.assignment_id
       and a.status in ('ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED')
      join public.riders r on r.id = a.rider_id
      join public.profiles pr on pr.id = r.user_id
     where o.id = p_order_id;
end;
$$;

-- Safe snapshot for the tracker/snapshot action: no OTP code, no rider phone.
create or replace function public.get_order_snapshot(p_order_id text)
returns jsonb
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
  v_user text := public.current_profile_id();
  v_result jsonb;
  v_contact jsonb;
begin
  if not (public.can_read_order(p_order_id)) then
    raise exception 'You cannot view this order.' using errcode = '42501';
  end if;
  select to_jsonb(s) into v_result
    from public.order_snapshots s where s.id = p_order_id;
  if v_result is null then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;

  if public.is_admin()
     or exists (select 1 from public.orders o
                 where o.id = p_order_id and o.student_id = v_user)
     or exists (select 1 from public.orders o
                 where o.id = p_order_id
                   and public.has_vendor_capability(o.vendor_id, 'orders')) then
    -- Owner student / vendor staff / admin may see payment status and contact.
    select jsonb_build_object(
             'name', r.name,
             'phone', case when pr.contact_consent then r.phone else null end
           )
      into v_contact
      from public.orders o
      join public.delivery_assignments a
        on a.id = o.assignment_id
       and a.status in ('ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED')
      join public.riders r on r.id = a.rider_id
      join public.profiles pr on pr.id = r.user_id
     where o.id = p_order_id;
    v_result := v_result || jsonb_build_object('rider', v_contact);
  else
    -- Assigned riders get order progress only: no payment record, no contact.
    v_result := v_result - 'payment';
  end if;
  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Execute privileges: RPCs are authenticated-only. Internal helpers are never
-- executable by clients. The service role key bypasses all of this and must
-- remain server-only.
-- -----------------------------------------------------------------------------

revoke all on function public.set_internal() from public, anon, authenticated;
revoke all on function public.clear_internal() from public, anon, authenticated;
revoke all on function public.write_audit(text, text, text, text, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.write_notification(text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.refresh_order_eta(text) from public, anon, authenticated;
revoke all on function public.notify_vendor_owners(text, text, text, text)
  from public, anon, authenticated;

grant execute on function public.create_order(text, text, text, text, text) to authenticated;
grant execute on function public.transition_order(text, text, text, integer) to authenticated;
grant execute on function public.respond_assignment(text, boolean) to authenticated;
grant execute on function public.rider_progress(text, text) to authenticated;
grant execute on function public.rider_complete(text, text) to authenticated;
grant execute on function public.admin_set_vendor_status(text, text) to authenticated;
grant execute on function public.admin_set_rider_status(text, text) to authenticated;
grant execute on function public.resolve_dispute(text, text) to authenticated;
grant execute on function public.save_location(text, text, text, integer, bigint, text)
  to authenticated;
grant execute on function public.toggle_location(text, boolean) to authenticated;
grant execute on function public.assign_rider(text, text) to authenticated;
grant execute on function public.verify_payment(text) to authenticated;
grant execute on function public.open_dispute(text, text) to authenticated;
grant execute on function public.mark_notifications_read(text[]) to authenticated;
grant execute on function public.get_my_order_otp(text) to authenticated;
grant execute on function public.get_assigned_rider_contact(text) to authenticated;
grant execute on function public.get_order_snapshot(text) to authenticated;

-- Belt and braces: no RPC above is callable anonymously.
revoke all on function public.create_order(text, text, text, text, text) from anon;
revoke all on function public.transition_order(text, text, text, integer) from anon;
revoke all on function public.respond_assignment(text, boolean) from anon;
revoke all on function public.rider_progress(text, text) from anon;
revoke all on function public.rider_complete(text, text) from anon;
revoke all on function public.admin_set_vendor_status(text, text) from anon;
revoke all on function public.admin_set_rider_status(text, text) from anon;
revoke all on function public.resolve_dispute(text, text) from anon;
revoke all on function public.save_location(text, text, text, integer, bigint, text) from anon;
revoke all on function public.toggle_location(text, boolean) from anon;
revoke all on function public.assign_rider(text, text) from anon;
revoke all on function public.verify_payment(text) from anon;
revoke all on function public.open_dispute(text, text) from anon;
revoke all on function public.mark_notifications_read(text[]) from anon;
revoke all on function public.get_my_order_otp(text) from anon;
revoke all on function public.get_assigned_rider_contact(text) from anon;
revoke all on function public.get_order_snapshot(text) from anon;

commit;

comment on function public.create_order(text, text, text, text, text) is
  'Atomic single-vendor checkout; idempotent per (profile, key) with TTL from platform_settings. All money is BIGINT paise.';
comment on function public.rider_complete(text, text) is
  'Returns {ok, orderId} or {ok:false, attempts, maxAttempts, message}. The OTP code is never returned.';
