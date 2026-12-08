import Link from 'next/link';
import { ArrowUpRight, ScrollText, ShieldCheck } from 'lucide-react';
import { AdminNav } from '@/components/admin/admin-nav';
import { AccessDenied } from '@/components/access-denied';
import { Brand } from '@/components/brand';
import { Notice } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Platform admin' };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer || viewer.user.role !== 'admin') return <AccessDenied area="admin console" />;

  return (
    <div className="min-h-screen bg-[#f4f3ee] lg:flex">
      <aside className="border-b border-line bg-ink text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-0">
        <div className="px-5 py-5 lg:py-7">
          <div className="[&_a]:text-white"><Brand /></div>
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Platform operations</p>
            <p className="mt-1 truncate text-sm font-bold">{viewer.user.name}</p>
            <p className="mt-0.5 truncate text-[11px] text-white/60">{viewer.user.email}</p>
          </div>
        </div>
        <AdminNav />
        <div className="hidden space-y-3 px-5 py-5 lg:block">
          <p className="flex items-center gap-2 text-[10px] leading-relaxed text-white/45">
            <ShieldCheck size={13} /> Role checks are enforced on the server
          </p>
          <Link href="/admin/settings#audit-log" className="flex items-center gap-2 text-[11px] font-semibold text-white/65 hover:text-white">
            <ScrollText size={13} /> View audit log
          </Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3.5 sm:px-7">
          <div className="flex items-center gap-2 text-sm">
            <ShieldCheck size={16} className="text-tomato" />
            <span className="font-bold">Platform admin</span>
            <span className="text-muted">/ console</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
            <Link href="/admin/settings#audit-log" className="font-semibold hover:text-tomato lg:hidden">Audit log</Link>
            <Link href="/" className="inline-flex items-center gap-1 font-bold hover:text-tomato">
              Student view <ArrowUpRight size={12} />
            </Link>
          </div>
        </header>
        <main className="px-4 py-7 sm:px-7 lg:px-9">
          <Notice tone="warn" className="mb-6">
            Sample-data demonstration. Vendors, menus, orders and audit events shown here are illustrative records, not real businesses or settled payments.
          </Notice>
          {children}
        </main>
      </div>
    </div>
  );
}
