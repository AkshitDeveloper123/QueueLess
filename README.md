# QueueLess

**Live demo:** <https://queue-less-re52.vercel.app> — runs the labelled demo with sample data.

QueueLess is a campus food-ordering and delivery-coordination prototype for NIT Jalandhar. It models the full handoff between students, vendor teams, vendor-owned riders, and platform administrators without inventing payments, GPS tracking, reviews, verified opening hours, or official vendor partnerships.

The app runs in one of two explicit modes:

- **Demo mode** — deterministic seeded data, no Supabase dependency, visible demo labelling, role switching, reset, and durable local state. This is the mode used for evaluation and the automatic default whenever Supabase credentials are absent.
- **Production mode** — Supabase-backed authentication, PostgreSQL, RLS, RPCs, and Realtime. It is selected automatically when Supabase credentials are present.

## Status and honesty notes

This repository contains a functional prototype, not a deployment-ready food business.

- Sample vendors, users, orders, locations, schedules, and analytics are **illustrative sample data**. The Snackers menu is a user-supplied, unverified demo catalog (149 items, 13 categories); all names, prices, spellings, portions and source time restrictions are preserved as provided. Menu item photos are illustrative stock images chosen by dish type, not Snackers-supplied or verified merchant photos.
- **Dominoz is an explicitly unaffiliated illustrative listing.** It is not a real partnership, endorsement, ordering integration, or representation of Domino's Pizza.
- There are **no payments**, real delivery fees, taxes, payouts, or financial settlement.
- There is **no GPS tracking**. Progress milestones are manually recorded by vendor staff and riders.
- There are **no user reviews or ratings**.
- Vendor hours in the prototype are configured sample schedules, not verified business hours.
- Production mode has **not been verified against a live Supabase project**. It was type-checked and built locally; its SQL schema and policies were exercised with embedded PostgreSQL/PGlite smoke tests only.

## Requirements

- Node.js 20+
- npm 10+
- Windows, macOS, or Linux
- Optional: a Supabase project for production mode

## Quick start (demo)

```bash
npm install
cp .env.example .env.local
# Keep NEXT_PUBLIC_APP_MODE=demo and DEMO_SESSION_SECRET set to a long random string.
npm run dev
```

Open <http://localhost:3000>.

1. Use the **Demo role switcher** in the header or `/demo`.
2. Switch through Student → Vendor → Rider → Admin to simulate a complete order.
3. Use **Reset demo data** at any time to restore the deterministic seed.

On a local/Node server, demo state is persisted atomically to `.data/demo-state.json` and survives server restarts. Serverless deployments such as Vercel keep it in memory instead. Reset restores `server/demo/seed.ts`. The file is gitignored and contains only sample data. See [DEPLOYMENT.md](./DEPLOYMENT.md) for Vercel-specific limits.

Use a dedicated local port for E2E runs if desired:

```bash
npm run dev -- --port 3200
```

## Production mode

Set:

```bash
NEXT_PUBLIC_APP_MODE=production
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Then apply migrations in `supabase/migrations/` to your Supabase project in filename order and create the four demo-like roles through your own secure onboarding process. The app does not create production accounts for you.

Production mode requires the URL and publishable key; the service role key is required server-side for privileged admin provisioning and migrations. Without Supabase credentials the app runs the clearly-labelled demo, so a preview deployment stays functional. See [DEPLOYMENT.md](./DEPLOYMENT.md) and [SECURITY.md](./SECURITY.md).

## Main flows

### Student

- Browse vendors and menus, search, filter, and view sample schedules.
- Customize items with required and optional choices.
- Manage a persistent cart, check delivery availability, and place an order.
- Track status, ETA, vendor and rider details, timeline, and OTP handoff code.
- View history, reorder, manage favourites and notifications, and edit profile.

### Vendor

- Manage availability and delivery windows.
- Create, edit, enable, and disable menu items and option groups.
- Review incoming orders, accept or reject with reasons, prepare, mark ready, and assign an owned rider.
- Use the kitchen board and analytics summary.
- Manage vendor staff and riders.

### Rider

- See only offers and deliveries assigned by the rider's owning vendor.
- Accept offers, mark pickup and progress milestones, arrive at the student hostel, and record the OTP spoken by the student.
- Never receive the OTP from the application UI or API projection.

### Admin

- Review platform-wide users, vendors, riders, orders, locations, and schedules.
- Approve or suspend vendors, resolve disputes, and adjust configuration.
- View explicitly modelled analytics with caveats about sample data.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run verify
```

`npm run verify` runs all checks in sequence. The build script uses Webpack because this environment's Windows/arm64 host does not have a compatible native Turbopack binding.

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — system boundaries, request flow, and role model
- [DATABASE.md](./DATABASE.md) — demo store and production schema
- [SECURITY.md](./SECURITY.md) — authorization model, RLS, OTP, and secrets
- [API.md](./API.md) — server actions and service surface
- [TESTING.md](./TESTING.md) — unit, integration, and E2E coverage
- [DEPLOYMENT.md](./DEPLOYMENT.md) — environments, migrations, and operational limits
- [DEMO_GUIDE.md](./DEMO_GUIDE.md) — scripted walkthrough and reset instructions
- [PRODUCT_DECISIONS.md](./PRODUCT_DECISIONS.md) — tradeoffs and explicitly out-of-scope features

## Repository layout

```text
app/                    Next.js App Router pages, layouts, and server actions
components/             UI primitives and role-specific components
lib/                    Shared domain types, validation, pricing, schedule, ETA, analytics
server/                 Mode-aware data access and services
  demo/                 Seed, JSON store, and demo services
  production/           Supabase mappers, reads, and mutations
supabase/migrations/    PostgreSQL schema, RLS policies, RPCs, Realtime publication
test/                   Vitest unit/integration tests and Playwright E2E specs
```

## Licence

Prototype code for demonstration and evaluation. Sample vendor names and data are illustrative and do not imply affiliation.
