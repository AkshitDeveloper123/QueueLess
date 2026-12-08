import { CartPanel } from '@/components/student/cart-panel';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your cart' };

export default async function CartPage() {
  const [state, viewer, location] = await Promise.all([getState(), getViewer(), getSelectedLocation()]);
  const cart = viewer ? state.carts[viewer.user.id] ?? [] : [];
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Your selection</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Shopping cart</h1>
      <p className="mt-3 text-sm text-muted">Delivering to {location.name}. One vendor per checkout keeps preparation and handoff simple.</p>
      <div className="mt-8"><CartPanel cart={cart} items={state.menuItems} vendors={state.vendors} extraFeePaise={location.extraDeliveryFeePaise} nowIso={new Date().toISOString()} /></div>
    </div>
  );
}
