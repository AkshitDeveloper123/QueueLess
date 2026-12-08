import Link from 'next/link';
import { MenuManager } from '@/components/vendor/menu-manager';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Menu management' };

export default async function VendorMenuPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId } = await getVendorContext(viewer);
  const state = await getState();
  const items = state.menuItems.filter((item) => item.vendorId === vendorId);
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Catalogue</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Menu management</h1>
      <p className="mt-2 text-sm text-muted">Edit products, availability and categories. Historical orders never change when a menu does.</p>
      {vendor.slug === 'snackers' ? (
        <Notice className="mt-5">Snackers uses the user-supplied menu. Names, prices, spellings and time restrictions are preserved as supplied and are not verified merchant data. Extra Mayonnaise and Extra Schezwan have no source-stated item association; they are offered as general extras. Variant/add-on prices, option availability and item serving windows can be edited below; past orders keep their snapshots.</Notice>
      ) : (
        <Notice className="mt-5">Variant and add-on prices, option availability and item serving windows can be edited below. Past orders keep their snapshots.</Notice>
      )}
      <div className="mt-6"><MenuManager vendor={vendor} items={items} /></div>
      <Link href="/vendor/menu/new" className="mt-5 inline-block text-xs font-bold text-tomato hover:underline">Open the add-product page →</Link>
    </div>
  );
}
