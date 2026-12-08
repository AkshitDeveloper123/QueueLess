-- =============================================================================
-- QueueLess / 0004_realtime.sql
-- =============================================================================
-- WARNING: NOT APPLIED OR TESTED AGAINST A LIVE SUPABASE PROJECT.
-- The Supabase SERVICE ROLE KEY bypasses RLS and is SERVER-ONLY.
--
-- Only `orders` and `order_status_events` are published. The browser tracker
-- subscribes with RLS filters:
--   orders:             id=eq.<order>
--   order_status_events: order_id=eq.<order>
-- RLS policies from 0002 apply to Realtime as well. Clients MUST set the same
-- filter (or an equivalent equality constraint) on every subscription so the
-- Realtime layer can apply RLS; a subscription without a matching filter will
-- not receive rows it cannot read and may be rejected. Never publish OTPs,
-- payments, audit logs, disputes, assignments, or notifications here.
-- =============================================================================

begin;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'order_status_events'
  ) then
    alter publication supabase_realtime add table public.order_status_events;
  end if;
end
$$;

-- The tracker filters on the primary key of UPDATE events. Full replica
-- identity keeps old values available to RLS checks for UPDATE/DELETE.
alter table public.orders replica identity full;
alter table public.order_status_events replica identity default;

-- Realtime delivers rows under the subscribing role's RLS policies. No
-- additional grants are needed: authenticated users already have SELECT via
-- the orders_scoped_read / events_scoped_read policies in 0002.

commit;
