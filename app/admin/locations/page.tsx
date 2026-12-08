import { AccessDenied } from '@/components/access-denied';
import { AdminHeading } from '@/components/admin/admin-ui';
import { LocationManager } from '@/components/admin/location-manager';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Locations' };

export default async function AdminLocationsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  const state = await getState();
  const campus = state.campuses[0];

  return (
    <div>
      <AdminHeading
        eyebrow="Campus configuration"
        title="Locations & handoff points"
        description="Manage the delivery locations students can choose and the approved point where a rider hands food over."
      />

      <Notice className="mt-6">
        Travel times and extra fees are operator-configured sample values used to compute estimates at checkout; they are not measured live. Vendors cannot edit this list, but saving a location adds it to every sample vendor&apos;s service areas.
      </Notice>

      <div className="mt-7">
        <LocationManager locations={state.locations} campusName={campus?.name ?? 'Default campus'} />
      </div>
    </div>
  );
}
