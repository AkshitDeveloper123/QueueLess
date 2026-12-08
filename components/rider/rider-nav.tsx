'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bike, ClipboardList, History, LayoutDashboard } from 'lucide-react';
import { cn } from '@/lib/utils';

const items = [
  { href: '/rider', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/rider/deliveries', label: 'Deliveries', icon: Bike },
  { href: '/rider/history', label: 'History', icon: History },
  { href: '/rider/profile', label: 'Profile', icon: ClipboardList },
];

export function RiderNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Rider navigation" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 py-1 sm:justify-center">
      {items.map((item) => {
        const active = item.href === '/rider' ? pathname === '/rider' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold transition-colors',
              active ? 'bg-surface text-ink shadow-sm' : 'text-white/65 hover:bg-white/10 hover:text-white',
            )}
          >
            <item.icon size={16} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
