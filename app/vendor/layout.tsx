import Link from 'next/link';
import {
  BarChart3, Bike, CalendarClock, ClipboardList, LayoutDashboard, Menu as MenuIcon,
  Settings, ShieldCheck, Store, Users,
} from 'lucide-react';
import { Brand } from '@/components/brand';
import { AccessDenied } from '@/components/access-denied';
import { getViewer } from '@/server/auth';
import { getVendorContext } from '@/server/context';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const nav = [
  { href: '/vendor', label: 'Overview', icon: LayoutDashboard },
  { href: '/vendor/orders', label: 'Orders', icon: ClipboardList },
  { href: '/vendor/menu', label: 'Menu', icon: MenuIcon },
  { href: '/vendor/availability', label: 'Availability', icon: CalendarClock },
  { href: '/vendor/delivery', label: 'Delivery board', icon: Bike },
  { href: '/vendor/riders', label: 'Riders', icon: Users },
  { href: '/vendor/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/vendor/settings', label: 'Settings', icon: Settings },
];

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'vendor_staff') return <AccessDenied area="vendor console" />;
  let context;
  try { context = await getVendorContext(viewer); } catch { return <AccessDenied area="vendor console" />; }

  return (
    <div className="min-h-screen bg-[#f4f3ee] lg:flex">
      <aside className="border-b border-line bg-ink text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-0">
        <div className="flex items-center justify-between px-5 py-5 lg:block lg:py-7">
          <div className="[&_a]:text-white"><Brand /></div>
          <div className="mt-5 hidden rounded-2xl border border-white/10 bg-white/5 p-3.5 lg:block">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Operating as</p>
            <p className="mt-1 text-sm font-bold">{context.vendor.name}</p>
            <p className="mt-0.5 text-[11px] capitalize text-white/60">{context.membership.role} access</p>
          </div>
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:px-3 lg:pb-0" aria-label="Vendor navigation">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={cn('flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold text-white/65 transition-colors hover:bg-white/10 hover:text-white')}>
              <item.icon size={16} /> {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden px-5 py-5 lg:block">
          <p className="flex items-center gap-2 text-[10px] leading-relaxed text-white/45"><ShieldCheck size={13} /> Vendor-scoped access</p>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3.5 sm:px-7">
          <div className="flex items-center gap-2 text-sm"><Store size={16} className="text-tomato" /><span className="font-bold">{context.vendor.name}</span><span className="text-muted">/ operations</span></div>
          <div className="flex items-center gap-2 text-[11px] text-muted"><span className="rounded-full bg-sage px-2.5 py-1 font-bold capitalize text-sage-deep">{context.membership.role}</span><Link href="/" className="font-bold hover:text-tomato">Student view</Link></div>
        </header>
        <main className="px-4 py-7 sm:px-7 lg:px-9">{children}</main>
      </div>
    </div>
  );
}
