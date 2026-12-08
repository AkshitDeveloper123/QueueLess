# Product Decisions

## Demo-first but not fake-real

The default experience is an explicitly labelled demo because evaluators need to exercise all four roles without Supabase credentials. Demo state is deterministic, persistent, resettable, and isolated from production adapters. Production mode requires full configuration and never silently falls back.

## One vendor per order

Campus vendors coordinate their own staff and riders. A cart is internally grouped so each checkout becomes one vendor order. This avoids ambiguous duty-of-care, settlement, and assignment questions in a multi-vendor order.

## Vendor-owned riders

There is no shared platform fleet. Riders belong to a vendor and can only see that vendor's assigned orders. This matches the prototype's operational assumption and makes authorization boundaries clearer.

## Manual milestones instead of GPS

No fake map movement is shown. Progress is a sequence of explicit staff/rider actions with timestamps. This is honest, testable, and works without location permissions or mapping infrastructure.

## OTP at handoff

The code is generated at order creation but hidden until the rider arrives. The rider must type the code spoken by the student. This demonstrates a verifiable handoff without pretending to implement SMS delivery.

## Integer paise and snapshots

All money is stored as integer paise. Orders snapshot prices, options, and delivery windows so later menu or schedule changes do not rewrite history. Client totals are never trusted.

## Configurable, not inferred, schedules

Delivery eligibility uses explicit IST schedule/window configuration. The app does not claim real or verified vendor opening hours. Demo schedules are intentionally broad so evaluation is possible at any hour.

## No payments, reviews, or partnerships

- Payments would imply real financial flows and compliance.
- Reviews would need identity, moderation, and anti-abuse design.
- Partnerships must not be implied by sample names. Dominoz is explicitly labelled unaffiliated.

## Admin limits

Admin can configure and moderate but cannot read customer OTP codes or act as a vendor/rider. This preserves the handoff security property and makes the role boundaries explicit.

## Webpack and Tailwind v3 builds

The local Windows/arm64 environment blocks native Next.js SWC and Tailwind v4 Oxide binaries through Application Control. Scripts therefore use `next dev --webpack` and `next build --webpack`, and styling uses Tailwind CSS v3's JavaScript-based content scanning. This keeps the prototype visually and functionally correct on the evaluation host; on other platforms the same scripts still work.

## Remaining tradeoffs

- Demo state is shared per deployment and unsuitable for real users.
- Production onboarding UI is out of scope.
- Realtime is optional with polling fallback.
- No external observability, rate limiting, MFA, or abuse detection is implemented.
- Live Supabase verification is required before real use.
