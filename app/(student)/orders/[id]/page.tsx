import { notFound } from 'next/navigation';
import { OrderTracker } from '@/components/student/order-tracker';
import { appMode } from '@/lib/config';
import { AppError } from '@/lib/errors';
import { getViewer } from '@/server/auth';
import { getOrderSnapshot } from '@/server/services';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order tracking' };

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) notFound();
  let order;
  try {
    order = await getOrderSnapshot(viewer, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 403) notFound();
    throw error;
  }
  const state = await getState();
  const vendor = state.vendors.find((entry) => entry.id === order.vendorId)!;
  const location = state.locations.find((entry) => entry.id === order.locationId)!;
  const assignment = state.assignments.find((entry) => entry.id === order.assignmentId);
  const rider = state.riders.find((entry) => entry.id === assignment?.riderId);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-10">
      <OrderTracker
        initialOrder={order}
        vendor={vendor}
        location={location}
        assignment={assignment}
        rider={rider}
        mode={appMode}
        isOwner={order.studentId === viewer.user.id}
        isNew={isNew === '1'}
      />
    </div>
  );
}
