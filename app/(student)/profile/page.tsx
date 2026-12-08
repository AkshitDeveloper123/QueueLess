import Link from 'next/link';
import { Bell, Heart, ShoppingBag, UserRound } from 'lucide-react';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const [viewer, state] = await Promise.all([getViewer(), getState()]);
  if (!viewer) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Sign in to view your profile</h1>
        <Link href="/login" className="mt-6 inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-white">Sign in</Link>
      </div>
    );
  }
  const orderCount = state.orders.filter((order) => order.studentId === viewer.user.id).length;
  const favourites = state.favourites[viewer.user.id];
  const notes = state.notifications.filter((note) => note.userId === viewer.user.id && !note.read).length;

  return (
    <div className="mx-auto max-w-[900px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Account</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Your profile</h1>
      <div className="mt-8 rounded-[26px] border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ink font-display text-2xl font-semibold text-white">{viewer.user.name[0]}</div>
          <div>
            <h2 className="font-display text-2xl font-semibold">{viewer.user.name}</h2>
            <p className="mt-1 text-sm text-muted">{viewer.user.email}</p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-tomato">{viewer.mode === 'demo' ? 'Demonstration student account' : 'Verified student account'}</p>
          </div>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {[
            { icon: ShoppingBag, label: 'Orders placed', value: orderCount, href: '/orders' },
            { icon: Heart, label: 'Saved items', value: (favourites?.vendorIds.length ?? 0) + (favourites?.itemIds.length ?? 0), href: '/favourites' },
            { icon: Bell, label: 'Unread updates', value: notes, href: '/notifications' },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="rounded-2xl border border-line p-4 transition-colors hover:border-tomato/30">
              <item.icon size={17} className="text-tomato" />
              <p className="mt-3 font-display text-2xl font-semibold tabular-nums">{item.value}</p>
              <p className="text-[11px] font-semibold text-muted">{item.label}</p>
            </Link>
          ))}
        </div>
        <div className="mt-7 flex flex-wrap gap-3 border-t border-line pt-6">
          <Link href="/settings" className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-ink-soft"><UserRound size={15} /> Edit settings</Link>
        </div>
      </div>
    </div>
  );
}
