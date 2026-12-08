import Link from 'next/link';
import { Bell, Compass, Heart, Home, Search, ShoppingBag, UserRound } from 'lucide-react';
import { Brand } from '@/components/brand';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { appMode } from '@/lib/config';
import { cn } from '@/lib/utils';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  let cartCount = 0;
  let unread = 0;
  if (viewer && appMode === 'demo') {
    const state = await getState();
    cartCount = (state.carts[viewer.user.id] ?? []).reduce((sum, item) => sum + item.quantity, 0);
    unread = state.notifications.filter((note) => note.userId === viewer.user.id && !note.read).length;
  }

  const links = [
    { href: '/explore', label: 'Explore', icon: Compass },
    { href: '/search', label: 'Search', icon: Search },
    { href: '/orders', label: 'Orders', icon: ShoppingBag },
    { href: '/favourites', label: 'Saved', icon: Heart },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-4 sm:px-6 lg:px-10">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-2 text-[13px] font-semibold text-ink-soft transition-colors hover:bg-warm hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <Link
              href="/cart"
              className="relative inline-flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[13px] font-bold transition-colors hover:border-ink/25"
              aria-label={`Cart, ${cartCount} items`}
            >
              <ShoppingBag size={16} />
              <span className="hidden sm:inline">Cart</span>
              {cartCount ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-tomato px-1 text-[10px] font-black text-white">{cartCount}</span>
              ) : null}
            </Link>
            <Link
              href="/notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-warm hover:text-ink"
              aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            >
              <Bell size={18} />
              {unread ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-tomato ring-2 ring-paper" /> : null}
            </Link>
            <Link
              href={viewer ? '/profile' : '/login'}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-bold text-white transition-colors hover:bg-ink-soft"
            >
              <UserRound size={16} />
              <span className="hidden sm:inline">{viewer ? viewer.user.name.split(' ')[0] : 'Sign in'}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      <footer className="mt-16 hidden border-t border-line bg-surface/60 md:block">
        <div className="mx-auto grid max-w-[1400px] gap-10 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:px-10">
          <div className="sm:col-span-2 lg:col-span-2">
            <Brand />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
              Campus food. Without the waiting, calling and guessing. Built around hostel handoffs and real campus kitchens.
            </p>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted/80">
              {appMode === 'demo' ? 'Demonstration environment · sample data only' : 'NIT Jalandhar campus'}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink">Discover</p>
            <div className="mt-4 flex flex-col gap-2.5 text-sm text-muted">
              <Link className="hover:text-tomato" href="/explore">All vendors</Link>
              <Link className="hover:text-tomato" href="/search">Find a dish</Link>
              <Link className="hover:text-tomato" href="/favourites">Your favourites</Link>
              <Link className="hover:text-tomato" href="/orders">Order history</Link>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink">QueueLess</p>
            <div className="mt-4 flex flex-col gap-2.5 text-sm text-muted">
              <Link className="hover:text-tomato" href="/about">About</Link>
              <Link className="hover:text-tomato" href="/contact">Contact & support</Link>
              <Link className="hover:text-tomato" href="/privacy">Privacy</Link>
              <Link className="hover:text-tomato" href="/terms">Terms</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-line/70 px-6 py-5 text-center text-[11px] text-muted">
          © {new Date().getFullYear()} QueueLess. Sample vendor listings are illustrative and do not indicate partnerships.
        </div>
      </footer>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Mobile navigation">
        {[
          { href: '/', label: 'Home', icon: Home },
          ...links.slice(0, 3),
          { href: viewer ? '/profile' : '/login', label: 'Account', icon: UserRound },
        ].map((link) => (
          <Link key={link.href + link.label} href={link.href} className={cn('flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-muted')}>
            <link.icon size={19} />
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
