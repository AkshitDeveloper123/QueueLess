# Database

## Demo mode

On a local/Node server, state lives in `.data/demo-state.json`, written atomically via a temporary file and rename. On Vercel the deployment filesystem is read-only, so the store skips persistence and keeps state in memory per serverless instance. The store is the single source of truth for users, vendors, menu items, option groups, orders, events, riders, staff, locations, schedules, notifications, carts, favourites, and disputes.

`server/demo/seed.ts` defines the deterministic starting state. The reset action replaces the JSON file with a fresh seed. All identities and business data are labelled as samples. Snackers is generated from `server/demo/snackers-menu.ts`: 13 categories, 149 items, 162 option groups and 485 options. The source menu is user-supplied and unverified; no fabricated descriptions, ratings or partnerships were added. Every item receives an illustrative stock photo selected by dish type; these are sample images, not merchant-supplied photography. Historical order snapshots use the generated stable item IDs and are not rewritten by later menu edits.

Demo collections are intentionally denormalized for fast full-stack simulation:

- Orders embed pricing, option, and delivery-window snapshots.
- Events are append-only.
- Carts are keyed by student id.
- IDs are stable strings such as `u_student`, `v_snackers`, and `o_1001`.

## Production mode

Migrations are in `supabase/migrations/`:

| File | Purpose |
| --- | --- |
| `0001_initial_schema.sql` | Core tables, enums, constraints, immutable events, snapshots |
| `0002_rls_policies.sql` | Row Level Security policies and helper functions |
| `0003_rpc_functions.sql` | Atomic order placement, OTP verification, and admin RPCs |
| `0004_realtime.sql` | Realtime publication for order updates |
| `0005_snackers_menu.sql` | Additive menu fields, source Snackers catalog with illustrative item images, and checkout window enforcement |

### Tables

- `profiles` — identity and role (`student`, vendor staff roles, `rider`, `admin`)
- `vendors` — vendor profile, owner, approval and suspension state
- `vendor_staff` — staff membership by vendor and staff role
- `riders` — vendor-owned rider records
- `locations` — campus delivery zones
- `delivery_windows` — configurable per-vendor or platform windows in IST
- `menu_categories`, `menu_items`, `option_groups` and `item_options` — menu and customization definitions; `menu_items` also carries optional IST `available_from_minute` / `available_to_minute` windows and source metadata fields
- `orders` — one vendor per order, status, idempotency key, snapshots, rider assignment
- `order_items` — selected options and per-item pricing snapshots
- `order_events` — immutable actor/timestamp/status event log
- `notifications` — user notifications
- `carts` and `cart_items` — student carts
- `favourites` — student favourites
- `disputes` — order dispute records

### Key invariants

- One vendor per order.
- One rider assignment per active delivery, and the rider must belong to the order's vendor.
- Integer paise for all money columns; option prices are non-negative deltas added to a server-held base price.
- Unique order idempotency key.
- Per-item serving windows use the same Asia/Kolkata minute convention as vendor schedules and are rechecked at add-to-cart and checkout.
- OTP stored as a hash, never plaintext, and never exposed in rider projections.
- Immutable order events: no update or delete policy for normal roles.
- RLS enabled on all user-facing tables.

### RPCs

Production mutations use explicit PostgreSQL functions for security-sensitive transitions, including:

- Atomic order placement with idempotency and server-side price recomputation.
- OTP verification and delivery completion.
- Admin vendor approval, suspension, rider/vendor changes, and dispute resolution.

The application does not silently write to underlying tables when an RPC is unavailable; missing permissions surface as an error.

### Validation status

The schema and policies were exercised locally with embedded PostgreSQL/PGlite smoke tests. They have **not** been applied to or verified against a live Supabase project. Run the migrations in a disposable Supabase project and review policy behavior before any real deployment.
