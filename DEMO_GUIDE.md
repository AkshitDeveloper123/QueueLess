# Demo Guide

## Start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The header shows a visible **Demo mode** label and role switcher.

## Identity switcher

Use the header role switcher or go to `/demo` to select:

- **Student** — customer journey
- **Snackers manager** — vendor console
- **Nescafé manager** — second vendor for cross-vendor checks
- **Dominoz manager** — explicitly unaffiliated illustrative listing
- **Rider · Snackers**, **Rider · Nescafé**, **Rider · Dominoz** — vendor-owned riders
- **Platform admin** — platform console

Switching changes the signed demo session identity. No password is needed because all identities are labelled samples.

## Scripted full walkthrough

1. **Student**
   1. Browse vendors and open a menu (for example Snackers). Its menu is a user-supplied, unverified source catalog; source spellings, prices and serving-time restrictions are preserved. Card photos are illustrative stock images selected by dish type, not photos supplied by Snackers.
   2. Add a customizable item and choose required options where the source defines variants (for example Noodles Veg / Non-Veg).
   3. Open the cart, verify integer-paise pricing, and check out.
   4. Place the order with a delivery window.
   5. Open the tracker; status begins at `pending`.
2. **Snackers manager**
   1. Switch identity and open the vendor console.
   2. Find the new order in Orders.
   3. Accept → start preparing → mark ready.
   4. Assign `Rider · Snackers`.
3. **Rider · Snackers**
   1. Open the rider dashboard and accept the offer.
   2. Mark pickup, progress, and arrival.
   3. The rider UI never shows the OTP code.
4. **Student**
   1. Return to the order tracker.
   2. After arrival, read the displayed handoff OTP and tell it to the rider.
5. **Rider · Snackers**
   1. Enter the spoken OTP and complete the delivery.
6. **Student**
   1. Refresh the tracker and confirm `delivered`.
   2. View history, reorder, or open a dispute if desired.

## Reset

Click **Reset demo data** in `/demo` or the header switcher. This restores:

- all users and roles,
- all vendors and menus,
- all sample orders and events,
- carts, favourites, notifications, and disputes,
- locations, windows, and schedules.

On a local/Node server, state persists to `.data/demo-state.json` until reset. On Vercel, state is held in memory per serverless instance and resets when the instance is recycled; see [DEPLOYMENT.md](./DEPLOYMENT.md).

## Negative checks

While using the demo:

- Switch to Student and visit `/vendor`, `/rider`, or `/admin`; access should be denied.
- Switch to Nescafé manager and try to open a Snackers order; access should be denied.
- Switch to a rider and inspect any order page; OTP must not appear.
- Attempt an invalid status transition; it should fail with a visible error.

## Labelling

All demo data is illustrative. **Dominoz is not affiliated with Domino's Pizza or any real vendor.** Hours, prices, riders, analytics, and notifications are sample constructs, not verified business information. Menu item photos are illustrative stock images, not verified merchant photos.
