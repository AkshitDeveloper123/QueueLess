'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3, Bike, CalendarClock, ClipboardList, LayoutDashboard,
  MapPin, Settings, Store, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const items = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/vendors', label: 'Vendors', icon: Store },
  { href: '/admin/riders', label: 'Riders', icon: Bike },
  { href: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { href: '/admin/locations', label: 'Locations', icon: MapPin },
  { href: '/admin/schedules', label: 'Schedules', icon: CalendarClock },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Platform admin navigation"
      data-testid="admin-nav"
      className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:px-3 lg:pb-0"
    >
      {items.map((item) => {
        const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-colors',
              active ? 'bg-white text-ink shadow-sm' : 'text-white/65 hover:bg-white/10 hover:text-white',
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
