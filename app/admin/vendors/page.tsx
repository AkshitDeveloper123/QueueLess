import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, TableFrame, tdClass, thClass } from '@/components/admin/admin-ui';
import { VendorStatusSelect } from '@/components/admin/vendor-status-select';
import { Notice, Stat } from '@/components/ui/primitives';
import { getVendorOpenState } from '@/lib/schedule';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vendors' };

export default async function AdminVendorsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const approved = state.vendors.filter((vendor) => vendor.approvalStatus === 'APPROVED').length;

  return (
    <div>
      <AdminHeading
        eyebrow="Marketplace"
        title="Vendors"
        description="Review approval status for sample shops and inspect the configuration currently stored for each one."
      />

      <Notice className="mt-6">
        Vendor names, cuisines and menus are illustrative sample listings. No real business is connected to this demonstration environment.
      </Notice>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sample vendors" value={state.vendors.length} detail="Illustrative listings" />
        <Stat label="Approved" value={approved} detail="Visible to students" />
        <Stat label="Pending" value={state.vendors.filter((vendor) => vendor.approvalStatus === 'PENDING').length} detail="Awaiting review" />
        <Stat label="Suspended" value={state.vendors.filter((vendor) => vendor.approvalStatus === 'SUSPENDED').length} detail="Blocked from orders" />
      </div>

      <TableFrame>
        <table className="w-full min-w-[1080px] text-left text-[13px]">
          <thead>
            <tr>
              <th scope="col" className={thClass}>Vendor</th>
              <th scope="col" className={thClass}>Approval status</th>
              <th scope="col" className={thClass}>Menu items</th>
              <th scope="col" className={thClass}>Accepting orders</th>
              <th scope="col" className={thClass}>Delivery</th>
              <th scope="col" className={thClass}>Kitchen load</th>
              <th scope="col" className={thClass}>Service areas</th>
              <th scope="col" className={thClass}>Customer view</th>
            </tr>
          </thead>
          <tbody>
            {state.vendors.map((vendor) => {
              const itemCount = state.menuItems.filter((item) => item.vendorId === vendor.id).length;
              const activeOrders = state.orders.filter((order) => order.vendorId === vendor.id && ['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status)).length;
              const openState = getVendorOpenState(vendor);
              return (
                <tr key={vendor.id} data-testid={`admin-vendor-${vendor.slug}`} className="hover:bg-warm/25">
                  <th scope="row" className={tdClass}>
                    <span className="font-bold">{vendor.name}</span>
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{vendor.slug} · {vendor.cuisine}</span>
                  </th>
                  <td className={tdClass}>
                    <VendorStatusSelect vendorId={vendor.id} slug={vendor.slug} status={vendor.approvalStatus} />
                  </td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{itemCount}</td>
                  <td className={tdClass}><Pill tone={vendor.acceptingOrders ? 'good' : 'neutral'}>{vendor.acceptingOrders ? 'Yes' : 'No'}</Pill></td>
                  <td className={tdClass}>
                    <Pill tone={vendor.deliveryEnabled ? 'info' : 'neutral'}>{vendor.deliveryEnabled ? 'Enabled' : 'Pickup only'}</Pill>
                    {vendor.paused ? <span className="mt-1 block text-[11px] text-amber-800">Paused</span> : null}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                    <span className="font-bold">{activeOrders} / {vendor.capacity}</span>
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">active / limit</span>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{vendor.serviceLocationIds.length}</td>
                  <td className={tdClass}>
                    <Pill tone={openState.open ? 'good' : openState.paused ? 'warn' : 'neutral'}>
                      {openState.open ? 'Open' : openState.paused ? 'Paused / closed' : 'Closed'}
                    </Pill>
                    <span className="mt-1 block max-w-[180px] text-[11px] leading-snug text-muted">{openState.reason}</span>
                  </td>
                </tr>
              );
            })}
            {!state.vendors.length ? <EmptyRow colSpan={8}>No sample vendors configured.</EmptyRow> : null}
          </tbody>
        </table>
      </TableFrame>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Approval changes are server-authorized and written to the audit log. Other vendor settings are edited by vendor staff in their own console.
      </p>
    </div>
  );
}
