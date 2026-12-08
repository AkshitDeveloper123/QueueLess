# QueueLess Supabase migrations

> **Warning — this schema has not been applied or tested against a live Supabase project.** Review it, run it in a disposable branch/project first, and verify every policy with real users before production use.

> **The Supabase service role key is a database admin credential. It is server-only.** It bypasses Row Level Security. Never put it in a browser bundle, mobile app, environment variable exposed to the client, or a client-side Supabase client.

## Files

| File | Purpose |
| --- | --- |
| `migrations/0001_initial_schema.sql` | All tables, constraints, indexes, `updated_at` triggers, money as `BIGINT` paise, IST schedule JSONB. |
| `migrations/0002_rls_policies.sql` | Authorization helpers, protected-field triggers, RLS on **every** table, explicit policies, safe `order_snapshots` view. |
| `migrations/0003_rpc_functions.sql` | `SECURITY DEFINER` RPCs for atomic order/delivery/admin operations, OTP disclosure, and safe snapshots. |
| `migrations/0004_realtime.sql` | Realtime publication for `orders` and `order_status_events` only, with RLS-filter guidance. |
| `migrations/0005_snackers_menu.sql` | Additive source-menu columns, `item_options.veg`, the user-supplied Snackers catalog, and per-item serving-window checks in `create_order()`. |

Apply in order with the Supabase CLI (`supabase db push` / `supabase link` first) or paste into the SQL editor one file at a time. The files are idempotent enough to re-run (`create ... or replace`, `drop policy if exists`, guarded publication adds), but 0001 uses `create table if not exists`, so it will **not** alter existing tables — use a fresh database for the first run.

## Domain assumptions

- **Naming:** SQL is `snake_case`; the app maps to the camelCase DTOs in `lib/types.ts`. `profiles.auth_user_id` links to `auth.users`; `profiles.id` is the app-level id used by carts, orders, and memberships.
- **Money:** every `*_paise` column is `BIGINT`. The client divides by 100 for display only.
- **Time:** all stored timestamps are `timestamptz`. Weekly schedules/intervals are JSONB using `day` (0=Sunday … 6=Saturday) and `startMinute`/`endMinute` in Asia/Kolkata wall-clock time; `endMinute <= startMinute` crosses midnight. `vendor_is_open_now()` and `vendor_can_deliver_to()` port `lib/schedule.ts`.
- **One vendor per order:** enforced at the DB level by `enforce_single_vendor_cart()` on `cart_items`, then revalidated inside `create_order()`.
- **Riders belong to vendors:** `riders.vendor_id` is required; there is no shared fleet. Riders cannot see other riders' assignments.
- **OTP:** stored in `delivery_otps` as a 6-digit string. No rider or public SELECT policy exists; only `get_my_order_otp()` returns it, and only to the owning student (or an admin) after pickup. `rider_complete()` compares internally and returns only success/attempt metadata. Consider encryption at rest (Vault/pgsodium) and short TTLs if you extend this in production.
- **Idempotency:** `create_order()` locks `(user, key)` with an advisory lock, checks `idempotency_keys` against the TTL in `platform_settings`, and returns the existing order id for retries.
- **State machine:** `can_transition()` in 0002 is a literal port of `TRANSITIONS` in `lib/state-machine.ts`. `vendor_role_can()` mirrors `vendorRoleCan` exactly (owner/manager: all; kitchen: orders only; coordinator: orders/riders/analytics). State changes go through RPCs; direct UPDATEs of protected fields are rejected by triggers.
- **Events/audit:** `order_status_events` and `audit_logs` are immutable by trigger; corrections must be appended as new events/records.
- **Per-item windows:** `menu_items.available_from_minute` / `available_to_minute` use the same IST minute convention as vendor schedules. An end value of `0` means “from the start time onward”. `create_order()` rechecks every cart line, so a stale cart cannot bypass a serving window.
- **Source menu:** 0005 imports the user-supplied, unverified Snackers demo catalog into the existing `menu_categories`, `menu_items`, `option_groups` and `item_options` tables. It preserves supplied names, prices, portions and ambiguities; it does not imply merchant verification or partnership. It removes only the six fabricated Snackers seed items and their options.
- **No fake data:** only the singleton `platform_settings` configuration row is inserted in 0001. Campus/vendor/rider seed data must be provisioned separately. 0005 is the explicit, labelled exception for the demo Snackers catalog. No vendor partnerships are implied.

## Authorization summary

- Anonymous/public: read active campuses, active locations/handoff points, approved + accepting + non-paused vendors, their available menu items/options, and platform settings. Nothing else.
- Students: own profile, cart, favourites, orders, notifications, disputes; `create_order`, `transition_order` (cancel), `open_dispute`, `get_my_order_otp`, `get_assigned_rider_contact`.
- Vendor staff: only their vendor's data, gated by membership + capability. `finances` (verify payments) and `settings` (vendor settings, memberships read) are owner/manager only. Membership writes are admin-only so non-admins cannot elevate roles.
- Riders: only assignments assigned to them and the orders attached to those assignments; `respond_assignment`, `rider_progress`, `rider_complete`. Rider phone is exposed to a student only via `get_assigned_rider_contact()` after the rider accepts and only with contact consent.
- Admins: broad read/update via `profiles.role = 'admin'`. Admin RPCs (`admin_set_vendor_status`, `admin_set_rider_status`, `resolve_dispute`, `save_location`, `toggle_location`) check `is_admin()` before mutating.

## Realtime note

The browser tracker subscribes with `id=eq.<order>` on `orders` and `order_id=eq.<order>` on `order_status_events`. Keep those filters: Realtime applies RLS only when the subscription carries an equality filter matching a readable row. Do not add OTPs, payments, audit logs, disputes, or notifications to the publication.
