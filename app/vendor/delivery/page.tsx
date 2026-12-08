import { KitchenBoard } from '@/components/vendor/kitchen-board';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Kitchen & delivery board' };

export default async function DeliveryPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendorId } = await getVendorContext(viewer);
  const state = await getState();
  const orders = state.orders.filter((order) => order.vendorId === vendorId && !['DELIVERED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED'].includes(order.status));
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Operations</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Kitchen & delivery board</h1>
      <p className="mt-2 text-sm text-muted">Cards move only through validated transitions. Riders belong to this vendor alone.</p>
      <Notice className="mt-5">Preparation milestones are recorded by the kitchen. Pickup and handoff milestones are recorded by the assigned rider; this board never fabricates progress.</Notice>
      <div className="mt-7"><KitchenBoard orders={orders} /></div>
    </div>
  );
}
