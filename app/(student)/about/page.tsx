import { Brand } from '@/components/brand';
import { ClipboardList, MapPin, MessageCircleMore } from 'lucide-react';

export const metadata = { title: 'About' };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[900px] px-4 py-14 sm:px-6 lg:px-10">
      <Brand />
      <p className="mt-9 text-[11px] font-black uppercase tracking-[0.18em] text-tomato">About QueueLess</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Built for campus food, not city delivery.</h1>
      <p className="mt-5 text-[15px] leading-[1.8] text-ink-soft">
        Students around campus often order by phone or messaging apps. That works until a message is missed, the kitchen is busy, or nobody knows where the food is. QueueLess replaces that uncertainty with one shared record of the order: what was requested, what the vendor is doing, who is carrying it and where the handoff happens.
      </p>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {[
          { icon: ClipboardList, title: 'One source of truth', body: 'Server-validated orders, item snapshots and an immutable event history.' },
          { icon: MapPin, title: 'Campus handoffs', body: 'Configurable hostels, approved points, windows and cutoffs — no invented access rules.' },
          { icon: MessageCircleMore, title: 'Fewer interruptions', body: 'Clear milestones and consent-based contact replace repeated calls.' },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-line bg-surface p-5">
            <item.icon size={20} className="text-tomato" />
            <h2 className="mt-4 text-sm font-bold">{item.title}</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{item.body}</p>
          </div>
        ))}
      </div>
      <p className="mt-10 rounded-2xl border border-line bg-surface/70 p-5 text-[13px] leading-relaxed text-muted">
        The current build ships with a clearly labelled demonstration environment. Snackers, Nescafé and Dominoz are sample listings used to explain the workflow; their menus, hours and prices are invented and no partnership is claimed. Production mode uses a separately configured Supabase project and real authenticated records.
      </p>
    </div>
  );
}
