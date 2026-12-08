# Security

## Authorization

Authorization is enforced on the server in:

- `server/context.ts` — resolves current user and claims.
- `server/auth.ts` — role, vendor, and rider-scope helpers.
- Layouts — route-level role gates.
- Server actions — mutation-level checks.
- Production RLS — database-level defense in depth.

Role rules:

- Students can only access their own profile, cart, orders, notifications, and favourites.
- Vendor staff can only access their assigned vendor's data.
- Riders can only access deliveries assigned by their owning vendor.
- Admin can moderate and configure the platform but cannot read customer OTP codes.
- Vendor owner/staff roles are distinct; rider is a separate vendor-scoped role.

## Sessions

### Demo

- `ql_demo_session` is an HMAC-signed httpOnly cookie containing a sample user id.
- Tampering invalidates the session.
- Role switching is an explicit demo feature and sets the signed cookie through a server action.
- Demo mode is visibly labelled in the UI and API responses where relevant.

### Production

- `@supabase/ssr` manages cookie-based sessions through `proxy.ts`.
- Identity is resolved with `getUser()`.
- Role and vendor/rider metadata are read from verified `getClaims()`.
- Client-provided role or vendor id is never trusted.

`SUPABASE_SERVICE_ROLE_KEY` is used only on the server for privileged RPCs and admin operations. It must never be exposed as a `NEXT_PUBLIC_*` variable.

## OTP handoff

- OTP is generated server-side at order creation and stored as a hash.
- Student tracker shows the code only after the rider reaches the handoff milestone.
- Rider views and API projections never contain OTP fields.
- Completion requires the rider to submit the code; the server compares it with the stored hash.
- No SMS or email delivery is implemented. The student physically shares the code with the rider.

## Input and data safety

- All server action inputs are parsed with Zod schemas.
- Enums, lengths, IDs, quantities, and option selections are validated.
- Client-supplied totals and prices are ignored.
- React escapes rendered data; no `dangerouslySetInnerHTML` is used for user content.
- Mutations return sanitized `ActionResult` values rather than leaking raw errors.

## RLS and database

All production tables have RLS enabled. Policies scope reads and writes by user id, vendor id, rider id, and admin role. Sensitive transitions go through RPCs with `security definer` where required and internal privilege checks. See [DATABASE.md](./DATABASE.md).

## Known limitations

This prototype intentionally lacks:

- Rate limiting and brute-force protection for OTP or login.
- Audit log export and SIEM integration.
- Real payment security or PCI scope.
- Email/SMS verification and MFA enforcement UI.
- Object storage and image upload validation.
- CSRF token beyond framework-level protections.
- Abuse detection, fraud checks, and moderation workflows beyond simple admin actions.
- Live penetration testing.

Do not treat the production adapter as a security audit-complete implementation. Review it and run a live Supabase security assessment before real use.
