# Architecture

## High-level boundaries

```text
Browser
  -> Next.js App Router pages and layouts (Server Components)
  -> Server Actions (Zod validation, authorization, ActionResult)
  -> Mode-aware server/services.ts
       -> server/demo/*       (deterministic JSON store)
       -> server/production/* (Supabase PostgreSQL + RPCs)
  -> Domain core in lib/*     (state machine, pricing, schedule, ETA, validation)
```

`server/context.ts` resolves the current identity and role:

- Demo: signed `ql_demo_session` httpOnly cookie containing a user id.
- Production: Supabase SSR cookies, `getUser()` for identity, verified `getClaims()` for role and vendor/rider metadata.

Every page and action uses this shared context. Client components only render data passed from the server; they do not decide authorization.

## Role model

| Role | Scope | Notes |
| --- | --- | --- |
| `student` | Own profile, cart, orders, notifications | Cannot access vendor/rider/admin consoles |
| `owner` | One vendor, its staff, riders, menu, orders | Owner is the vendor account owner |
| `manager` | One vendor, operational console | Staff role |
| `kitchen` | One vendor, kitchen/order preparation | Staff role |
| `coordinator` | One vendor, assignment and dispatch | Staff role |
| rider | Orders assigned by owning vendor only | Riders are vendor-owned; no shared fleet |
| `admin` | Platform configuration and moderation | Cannot see customer OTP codes |

Vendor staff roles share a `vendor_id`. Authorization helpers derive the vendor id from the server context, not from request parameters.

## Mode selection

`lib/config.ts` reads `NEXT_PUBLIC_APP_MODE` and validates it at module load:

- `demo`: uses local store and demo identity switching.
- `production`: requires complete Supabase URL, anon key, and service role key.

There is no automatic fallback. If production configuration is missing, the app fails with an explicit configuration error.

## Request flow for an order

1. Student validates schedule and delivery window, customizes items, and places an order through `createOrder`.
2. Domain validation recomputes pricing from a server-side menu snapshot; client-supplied totals are ignored.
3. The order is persisted with immutable `price_snapshot`, option snapshots, and delivery window snapshot.
4. Vendor accepts (`pending -> accepted`) or rejects (`pending -> rejected`).
5. Vendor prepares (`accepted -> preparing -> ready`) and assigns a vendor-owned rider.
6. Rider accepts the offer, marks pickup, progresses milestones, and arrives.
7. Student sees the one-time handoff OTP in the tracker after the rider has arrived.
8. Rider enters the code spoken by the student; server compares it with the stored hash and marks delivered.
9. Every status change appends an immutable event with actor, timestamp, and notes.

The state machine in `lib/state-machine.ts` is the only allowed transition mechanism. Invalid transitions throw `AppError` and return `{ ok: false, error }` from actions.

## Idempotency and money

- Each order carries an `idempotency_key`.
- The demo store and production RPC enforce one order per key.
- All monetary values are integer paise.
- Pricing is recomputed server-side from menu snapshots; totals are never trusted from the client.

## Delivery model

- Delivery is confined to configurable campus zones and windows.
- Schedules are represented in IST and evaluated with an explicit timezone helper.
- No GPS is used. Rider progress is a sequence of manual milestones.
- Riders belong to exactly one vendor and can only see offers/orders assigned by that vendor.

## Realtime

Demo mode uses bounded polling for order tracker updates. Production mode subscribes to a Supabase Realtime channel scoped to the order, with polling as a resilience fallback. Rider projections never include OTP fields.

## Observability limitations

This prototype does not include external logging, metrics, tracing, error reporting, rate limiting, abuse detection, or SMS/email delivery. These are documented in [SECURITY.md](./SECURITY.md) and [PRODUCT_DECISIONS.md](./PRODUCT_DECISIONS.md) rather than implied by the UI.
