import { OrderQueue } from '@/components/vendor/order-queue';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order management' };

export default async function VendorOrdersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendorId } = await getVendorContext(viewer);
  const state = await getState();
  const orders = state.orders.filter((order) => order.vendorId === vendorId);
  const riders = state.riders.filter((rider) => rider.vendorId === vendorId);
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Live queue</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Order management</h1>
      <p className="mt-2 text-sm text-muted">Accept, prepare and hand off orders using validated transitions only.</p>
      <div className="mt-7"><OrderQueue orders={orders} riders={riders} /></div>
    </div>
  );
}
