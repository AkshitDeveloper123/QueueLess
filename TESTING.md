# Testing

## Commands

```bash
npm test          # Vitest unit and integration tests
npm run test:e2e  # Playwright end-to-end tests
npm run typecheck
npm run lint
npm run build
npm run verify    # all of the above in sequence
```

## Unit and integration (Vitest)

Tests in `test/*.test.ts` cover:

- Integer paise pricing, option constraints, quantity math, and snapshot integrity.
- The user-supplied Snackers catalog: 149 items, 13 categories, 162 option groups, 485 options, seven preserved source ambiguities, and 149 illustrative item images (39 unique stock photos).
- Source variant/add-on totals (for example Noodles Veg ₹55 / Non-Veg ₹110 plus ₹10 extra mayonnaise) and immutable order snapshots after vendor price edits.
- Per-item IST serving windows and cart rejection outside those windows.
- Vendor-scoped menu authorization and rejection of cross-vendor edits.
- Order state-machine transitions and rejected invalid transitions.
- Schedule and delivery-window evaluation in IST.
- Validation schemas and malformed input rejection.
- OTP hashing/verification and rider-safe projections.
- ETA calculation and analytics derivations.
- Demo repository behavior, idempotency, and event immutability.

Production SQL was also exercised through embedded PostgreSQL/PGlite smoke tests during development. Those scripts are not part of the default npm test command because they require a native/embedded database runtime. Live Supabase testing remains outstanding.

## End-to-end (Playwright)

`playwright.config.ts` runs against a dedicated demo server on port 3200 using `channel: 'chromium'`. It sets demo mode environment variables and reuses an existing server on that port when available.

Run:

```bash
npm run test:e2e
```

Specs cover:

1. **Role switcher and reset** — demo labelling, switching identities, and reset.
2. **Negative authorization** — students blocked from vendor/rider/admin consoles; cross-vendor and cross-rider access denied; OTP hidden from rider views.
3. **Full order workflow** — browse the source Snackers menu → add `Peri Peri Fries` → cart → checkout → order → vendor accept/prepare/ready/assign → rider accept/pickup/progress/arrive → student OTP read → rider OTP completion → student sees delivered.

The full workflow uses stable `data-testid` hooks rather than brittle text selectors.

## Manual verification checklist

- [ ] Demo mode label is visible on public and role pages.
- [ ] Role switcher changes identity and available navigation.
- [ ] Reset restores menus, orders, and carts.
- [ ] Student can place, track, and reorder an order.
- [ ] Snackers shows the unverified source-menu and illustrative-image notices; all 149 cards show sample photos; source names, prices and serving-time badges are visible, and out-of-window items cannot be ordered.
- [ ] Vendor can edit a source item's base price, option prices, availability and serving window without changing historical order snapshots.
- [ ] Vendor cannot see another vendor's orders.
- [ ] Rider cannot see unassigned or other-vendor orders.
- [ ] Rider never sees the OTP code.
- [ ] Admin cannot see OTP codes.
- [ ] Invalid transition returns a user-visible error.
- [ ] Responsive layouts work at mobile and desktop widths.

## Verification status

`npm run verify` passed on 18 Nov 2026 after the image rollout: lint, TypeScript, 32 Vitest tests, 6 Playwright tests, and the Webpack production build all succeeded. A live browser check showed all 149 Snackers cards with 149 image elements and 39 unique sample-photo sources; all eight sampled images decoded successfully, the source-menu and illustrative-image notices were visible, and there were no console errors or horizontal overflow. The local environment emitted non-fatal warnings about the blocked native SWC binary and used the WASM fallback; these did not fail the build.

## Current limitation

Full Chromium is installed; Chrome Headless Shell failed to download in this environment, so the config uses `channel: 'chromium'`. Production mode E2E requires a configured Supabase project and is not part of the default demo suite. Live Supabase verification remains outstanding.
