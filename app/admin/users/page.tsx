import { AccessDenied } from '@/components/access-denied';
import { AdminHeading, EmptyRow, Pill, TableFrame, tdClass, thClass } from '@/components/admin/admin-ui';
import { Notice, Stat } from '@/components/ui/primitives';
import type { VendorRole } from '@/lib/types';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Users' };

const roleTone = {
  student: 'info',
  vendor_staff: 'good',
  rider: 'warn',
  admin: 'bad',
} as const;

export default async function AdminUsersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const activeCount = state.users.filter((user) => user.active).length;

  function association(userId: string, role: string) {
    if (role === 'vendor_staff') {
      const memberships = state.memberships.filter((membership) => membership.userId === userId && membership.active);
      if (!memberships.length) return 'No active vendor membership';
      return memberships.map((membership) => {
        const vendor = state.vendors.find((entry) => entry.id === membership.vendorId);
        return `${vendor?.name ?? membership.vendorId} · ${membership.role as VendorRole}`;
      }).join(', ');
    }
    if (role === 'rider') {
      const rider = state.riders.find((entry) => entry.userId === userId);
      if (!rider) return 'No rider profile';
      const vendor = state.vendors.find((entry) => entry.id === rider.vendorId);
      return `${vendor?.name ?? rider.vendorId} · ${rider.approvalStatus}`;
    }
    if (role === 'student') {
      return state.campuses.find((campus) => campus.id === state.users.find((user) => user.id === userId)?.campusId)?.name ?? 'No campus assigned';
    }
    return 'Platform operations';
  }

  return (
    <div>
      <AdminHeading
        eyebrow="Identity directory"
        title="Users"
        description="Read-only directory of the demo profiles used to exercise student, vendor, rider and admin workflows."
      />

      <Notice tone="warn" className="mt-6">
        Roles are deliberately not editable here. In production, identity and role assignment belong to the identity provider and admin provisioning process; changing a role in application data would not change actual access.
      </Notice>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="Demo users" value={state.users.length} detail="All profiles" />
        <Stat label="Active" value={activeCount} detail="Can sign in" />
        <Stat label="Inactive" value={state.users.length - activeCount} detail="Access blocked" />
      </div>

      <TableFrame>
        <table className="w-full min-w-[900px] text-left text-[13px]">
          <thead>
            <tr>
              <th scope="col" className={thClass}>Name</th>
              <th scope="col" className={thClass}>Email</th>
              <th scope="col" className={thClass}>Role</th>
              <th scope="col" className={thClass}>Membership / vendor / campus</th>
              <th scope="col" className={thClass}>Active</th>
            </tr>
          </thead>
          <tbody>
            {state.users.map((user) => (
              <tr key={user.id} className="hover:bg-warm/25">
                <th scope="row" className={`${tdClass} whitespace-nowrap font-bold`}>
                  {user.name}
                  <span className="mt-0.5 block text-[11px] font-normal text-muted">{user.id}</span>
                </th>
                <td className={tdClass}>{user.email}</td>
                <td className={tdClass}><Pill tone={roleTone[user.role]}>{user.role.replace('_', ' ')}</Pill></td>
                <td className={tdClass}>{association(user.id, user.role)}</td>
                <td className={tdClass}>
                  <Pill tone={user.active ? 'good' : 'bad'}>{user.active ? 'Active' : 'Inactive'}</Pill>
                </td>
              </tr>
            ))}
            {!state.users.length ? <EmptyRow colSpan={5}>No demo users recorded.</EmptyRow> : null}
          </tbody>
        </table>
      </TableFrame>
      <p className="mt-3 text-[11px] text-muted">
        Active status shown here reflects the stored demo profile. Server-side authorization uses the signed-in viewer, not this table.
      </p>
    </div>
  );
}
