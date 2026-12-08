import Link from 'next/link';
import { MenuManager } from '@/components/vendor/menu-manager';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Add product' };

export default async function NewProductPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return null;
  const { vendor, vendorId } = await getVendorContext(viewer);
  const state = await getState();
  return (
    <div>
      <Link href="/vendor/menu" className="text-xs font-bold text-tomato hover:underline">← Back to menu</Link>
      <p className="mt-5 text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Catalogue</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Add a product</h1>
      <p className="mt-2 text-sm text-muted">The add-product dialog is open below. Save to publish it to your sample storefront immediately.</p>
      <div className="mt-6"><MenuManager vendor={vendor} items={state.menuItems.filter((item) => item.vendorId === vendorId)} startNew /></div>
    </div>
  );
}
