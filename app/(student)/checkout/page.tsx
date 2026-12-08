import Link from 'next/link';
import { CheckoutForm } from '@/components/student/checkout-form';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';
import { validateCart } from '@/lib/pricing';
import { canDeliverTo, getVendorOpenState } from '@/lib/schedule';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const [state, viewer, location] = await Promise.all([getState(), getViewer(), getSelectedLocation()]);
  if (!viewer || viewer.user.role !== 'student') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Sign in to check out</h1>
        <p className="mt-3 text-sm text-muted">Use the demonstration student role to place a sample order.</p>
        <Link href="/login" className="mt-6 inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-white">Go to sign in</Link>
      </div>
    );
  }
  const cart = state.carts[viewer.user.id] ?? [];
  const validation = validateCart(cart, state.menuItems, state.vendors, location.extraDeliveryFeePaise);
  const vendor = state.vendors.find((entry) => entry.id === validation.vendorId);
  const status = vendor ? getVendorOpenState(vendor) : undefined;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Almost there</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Checkout</h1>
      <p className="mt-3 text-sm text-muted">Handoff at {location.name}. No room numbers or unnecessary personal details are collected.</p>
      {status && !status.open ? <Notice tone="warn" className="mt-6">{vendor?.name} is currently {status.reason.toLowerCase()}. You will not be able to submit until it is accepting orders.</Notice> : null}
      {vendor && !canDeliverTo(vendor, location.id) ? <Notice tone="warn" className="mt-3">{vendor.name} has no configured delivery window to {location.name} right now.</Notice> : null}
      <div className="mt-8">
        <CheckoutForm
          cart={cart}
          items={state.menuItems}
          vendors={state.vendors}
          locations={state.locations}
          selectedLocation={location}
        />
      </div>
    </div>
  );
}
