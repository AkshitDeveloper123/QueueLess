# API

QueueLess uses Next.js Server Actions as its primary mutation API. Reads happen in Server Components through mode-aware data access. There is no public REST API in this prototype.

## Result contract

Actions return:

```ts
type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };
```

Domain failures throw `AppError`, which action wrappers convert to a safe error string. Authorization failures never expose internal details.

## Student actions

| Action | Purpose |
| --- | --- |
| `createOrder(input)` | Validate cart, schedule, and idempotency; recompute price; place order |
| `cancelOrder(input)` | Cancel only a student's eligible order |
| `reorder(input)` | Copy a previous order's items into the cart |
| `toggleFavourite(input)` | Add/remove vendor favourite |
| `addNotification` / `markNotificationRead` | Notification management |
| `updateProfile(input)` | Update student profile fields |
| `setCartItem`, `removeCartItem`, `clearCart` | Cart operations |
| `openDispute(input)` | Record an order dispute |

## Vendor actions

| Action | Purpose |
| --- | --- |
| `acceptOrder`, `rejectOrder` | Pending order decisions with allowed reasons |
| `startPreparing`, `markReady` | Kitchen lifecycle transitions |
| `assignRider`, `unassignRider` | Assign/reassign an owned rider |
| `createMenuItem`, `updateMenuItem`, `toggleMenuItem` | Menu management |
| `setAvailability`, `setDeliveryWindows` | Availability and schedule configuration |
| `inviteStaff`, `updateStaffRole`, `removeStaff` | Vendor team management |
| `createRider`, `updateRider`, `deactivateRider` | Vendor-owned rider management |
| `markOrderArrived` / milestones | Manual progression (where used) |

## Rider actions

| Action | Purpose |
| --- | --- |
| `acceptOffer` | Accept an assigned delivery offer |
| `declineOffer` | Decline with reason |
| `markPickedUp` | Record pickup milestone |
| `markEnRoute` / `markArrived` | Record delivery progress |
| `riderComplete(input)` | Submit OTP spoken by the student; server verifies hash |

Rider action inputs never include `otp.code`, and rider projections never return it.

## Admin actions

| Action | Purpose |
| --- | --- |
| `approveVendor`, `suspendVendor`, `reinstateVendor` | Vendor moderation |
| `updateVendorDetails` | Vendor profile configuration |
| `createLocation`, `updateLocation`, `toggleLocation` | Campus zones |
| `setSchedule`, `setWindow` | Platform schedule configuration |
| `resolveDispute` | Dispute resolution |
| `updateUserRole` / `deactivateUser` | User administration |
| `reassignOrder` | Admin order intervention |

Production admin mutations call SQL RPCs directly to preserve database-side authorization.

## Demo-only actions

| Action | Purpose |
| --- | --- |
| `switchDemoRole(userId)` | Change signed demo session identity |
| `resetDemoData()` | Restore deterministic seed state |

These actions are disabled or unavailable in production mode.

## Internal service surface

`server/services.ts` exports mode-aware implementations with matching signatures for demo and production. Domain implementations live in:

- `server/demo/services.ts`
- `server/production/index.ts`

Read helpers live in `server/data.ts` and `server/production/read.ts`. Production projections are deliberately narrow (for example, rider-safe order views).
