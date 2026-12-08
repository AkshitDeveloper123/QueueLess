import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, TableFrame, tdClass, thClass } from '@/components/admin/admin-ui';
import { RiderStatusSelect } from '@/components/admin/rider-status-select';
import { Notice, Stat } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Riders' };

export default async function AdminRidersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const approved = state.riders.filter((rider) => rider.approvalStatus === 'APPROVED').length;
  const active = state.riders.filter((rider) => rider.active).length;

  return (
    <div>
      <AdminHeading
        eyebrow="Delivery network"
        title="Riders"
        description="Platform-level review of delivery partners recorded in the sample marketplace."
      />

      <Notice tone="warn" className="mt-6">
        QueueLess uses a vendor-owned rider model: every rider belongs to one vendor, is hired and toggled by that vendor, and only receives offers for that vendor&apos;s orders. Platform admins review approval status here; they do not dispatch or reassign deliveries.
      </Notice>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="Sample riders" value={state.riders.length} detail="Across all vendors" />
        <Stat label="Approved" value={approved} detail="Eligible for offers" />
        <Stat label="Active" value={active} detail="Set by their vendor" />
      </div>

      <TableFrame>
        <table className="w-full min-w-[960px] text-left text-[13px]">
          <thead>
            <tr>
              <th scope="col" className={thClass}>Rider</th>
              <th scope="col" className={thClass}>Owning vendor</th>
              <th scope="col" className={thClass}>Approval status</th>
              <th scope="col" className={thClass}>Active</th>
              <th scope="col" className={thClass}>Available</th>
              <th scope="col" className={thClass}>Assignments</th>
            </tr>
          </thead>
          <tbody>
            {state.riders.map((rider) => {
              const vendor = state.vendors.find((entry) => entry.id === rider.vendorId);
              const user = state.users.find((entry) => entry.id === rider.userId);
              const assignments = state.assignments.filter((assignment) => assignment.riderId === rider.id).length;
              return (
                <tr key={rider.id} className="hover:bg-warm/25">
                  <th scope="row" className={tdClass}>
                    <span className="font-bold">{rider.name}</span>
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{user?.email ?? rider.userId}{rider.phone ? ` · ${rider.phone}` : ''}</span>
                  </th>
                  <td className={tdClass}>
                    <span className="font-semibold">{vendor?.name ?? rider.vendorId}</span>
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{vendor?.slug ?? 'Unknown vendor'}</span>
                  </td>
                  <td className={tdClass}>
                    <RiderStatusSelect riderId={rider.id} riderName={rider.name} status={rider.approvalStatus} />
                  </td>
                  <td className={tdClass}><Pill tone={rider.active ? 'good' : 'neutral'}>{rider.active ? 'Active' : 'Inactive'}</Pill></td>
                  <td className={tdClass}><Pill tone={rider.available ? 'info' : 'neutral'}>{rider.available ? 'Available' : 'Busy / off'}</Pill></td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{assignments}</td>
                </tr>
              );
            })}
            {!state.riders.length ? <EmptyRow colSpan={6}>No riders recorded.</EmptyRow> : null}
          </tbody>
        </table>
      </TableFrame>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Active and available flags are maintained by vendor staff and riders through their own consoles; approval changes made here are audit-logged and server-authorized.
      </p>
    </div>
  );
}
