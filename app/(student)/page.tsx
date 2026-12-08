import Link from 'next/link';
import { ArrowRight, Bike, Check, ChefHat, ClipboardCheck, Search, Sparkles, UtensilsCrossed } from 'lucide-react';
import { Brand } from '@/components/brand';
import { FoodImage } from '@/components/food-image';
import { LocationPicker } from '@/components/location-picker';
import { VendorCard } from '@/components/vendor-card';
import { Button } from '@/components/ui/button';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { getSelectedLocation } from '@/server/location';
import { canDeliverTo } from '@/lib/schedule';
import { formatPaise } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [state, location, viewer] = await Promise.all([getState(), getSelectedLocation(), getViewer()]);
  const vendors = state.vendors.filter((vendor) => vendor.approvalStatus === 'APPROVED');
  const delivering = vendors.filter((vendor) => canDeliverTo(vendor, location.id));
  const featuredItems = state.menuItems.filter((item) => item.popular && item.available).slice(0, 4);
  const categories = [
    { label: 'Momos & snacks', query: 'momos', icon: '🥟' },
    { label: 'Coffee', query: 'coffee', icon: '☕' },
    { label: 'Pizza', query: 'pizza', icon: '🍕' },
    { label: 'Quick meals', query: 'meal', icon: '🍛' },
    { label: 'Desserts', query: 'brownie', icon: '🍫' },
  ];

  return (
    <>
      <section className="relative overflow-hidden border-b border-line/70">
        <div className="pointer-events-none absolute -right-32 -top-40 h-[520px] w-[520px] rounded-full bg-sage/60 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 bottom-0 h-72 w-72 rounded-full bg-[#f6ddd2]/70 blur-3xl" />
        <div className="relative mx-auto grid max-w-[1400px] items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-10 lg:py-20">
          <div className="animate-fade-up">
            <div className="mb-7 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-[11px] font-bold text-ink-soft">
                <span className="h-2 w-2 rounded-full bg-tomato" /> NIT Jalandhar campus
              </span>
              <LocationPicker locations={state.locations} selectedId={location.id} variant="hero" />
            </div>
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-tomato">Campus food, rethought</p>
            <h1 className="mt-4 max-w-xl font-display text-[clamp(2.8rem,6vw,5.2rem)] font-semibold leading-[0.98] tracking-[-0.045em] text-balance">
              Your campus cravings.
              <span className="block text-tomato">Minus the calling.</span>
            </h1>
            <p className="mt-6 max-w-lg text-[15px] leading-[1.75] text-ink-soft sm:text-base">
              Discover campus food, order in seconds and know exactly when your food is ready —
              from the kitchen to your approved handoff point.
            </p>
            <form action="/search" method="get" className="mt-8 flex w-full max-w-lg flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  name="q"
                  placeholder="Search momos, coffee, pizza…"
                  aria-label="Search food and vendors"
                  className="h-13 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-sm shadow-sm outline-none transition-colors placeholder:text-muted focus:border-tomato focus:ring-2 focus:ring-tomato/15"
                />
              </div>
              <Button type="submit" size="lg" className="shrink-0">Find food <ArrowRight size={16} /></Button>
            </form>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] font-medium text-muted">
              <span className="inline-flex items-center gap-2"><Check size={15} className="text-sage-deep" /> One shop per order</span>
              <span className="inline-flex items-center gap-2"><Check size={15} className="text-sage-deep" /> Approved handoff points</span>
              <span className="inline-flex items-center gap-2"><Check size={15} className="text-sage-deep" /> Live order milestones</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[460px] animate-fade-up lg:mr-0" aria-label="QueueLess order tracking preview">
            <div className="absolute -left-6 top-10 hidden rounded-2xl border border-line bg-surface px-4 py-3 shadow-lift sm:block">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Kitchen update</p>
              <p className="mt-1 text-sm font-bold">Ready for pickup</p>
            </div>
            <div className="absolute -right-4 bottom-16 hidden rounded-2xl border border-line bg-surface px-4 py-3 shadow-lift sm:block">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">ETA window</p>
              <p className="mt-1 text-sm font-bold">6:10 – 6:25 PM</p>
            </div>
            <div className="relative rounded-[36px] border-[8px] border-ink bg-surface p-5 shadow-lift">
              <div className="mb-5 flex items-center justify-between">
                <Brand compact />
                <span className="rounded-full bg-sage px-2.5 py-1 text-[10px] font-bold text-sage-deep">Order #410037</span>
              </div>
              <div className="rounded-2xl bg-warm/60 p-4">
                <p className="text-xs font-semibold text-muted">Snackers · Sample order</p>
                <p className="mt-1 font-display text-xl font-semibold">Veg momos + peri fries</p>
                <p className="mt-2 text-xs text-ink-soft">BH2 approved handoff point · Cash at handoff</p>
              </div>
              <ol className="mt-6 space-y-0">
                {[
                  ['Order placed', '6:02 PM', true],
                  ['Accepted by vendor', '6:03 PM', true],
                  ['Being prepared', '6:05 PM', true],
                  ['Ready for pickup', '6:12 PM', true],
                  ['On the way to BH2', 'In progress', false],
                  ['Handoff & delivery code', 'Pending', false],
                ].map(([label, time, done], index, list) => (
                  <li key={String(label)} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-white ${done ? 'bg-sage-deep' : index === 4 ? 'bg-tomato' : 'bg-line'}`}>
                        {done ? <Check size={12} /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      {index < list.length - 1 ? <span className={`h-8 w-0.5 ${done ? 'bg-sage-deep/50' : 'bg-line'}`} /> : null}
                    </div>
                    <div className="flex flex-1 items-start justify-between gap-3 pt-0.5">
                      <p className={`text-[13px] font-semibold ${done ? 'text-ink' : 'text-muted'}`}>{String(label)}</p>
                      <p className="text-[11px] text-muted">{String(time)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line p-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">K</div>
                <div className="flex-1">
                  <p className="text-xs font-bold">Karan · Snackers rider</p>
                  <p className="text-[11px] text-muted">Assigned · contact on request</p>
                </div>
                <Bike size={16} className="text-tomato" />
              </div>
              <p className="mt-4 text-center text-[10px] text-muted">Illustrative preview · not a live order or GPS tracking</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Near you</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Vendors serving {location.name}</h2>
            <p className="mt-2 text-sm text-muted">Availability and hours below are illustrative sample configuration.</p>
          </div>
          <Button asChild variant="outline"><Link href="/explore">See all vendors <ArrowRight size={15} /></Link></Button>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {delivering.map((vendor) => <VendorCard key={vendor.id} vendor={vendor} location={location} featured />)}
        </div>
        {!delivering.length ? (
          <p className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-6 text-sm text-muted">
            No sample vendors are configured to deliver to {location.name} in the current demonstration window. Try another location.
          </p>
        ) : null}
      </section>

      <section className="border-y border-line/70 bg-surface/50">
        <div className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Start with a craving</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Browse by category</h2>
            </div>
            <Link href="/search" className="hidden text-sm font-semibold text-tomato hover:underline sm:block">All dishes</Link>
          </div>
          <div className="no-scrollbar mt-7 flex gap-3 overflow-x-auto pb-2">
            {categories.map((category) => (
              <Link
                key={category.query}
                href={`/search?q=${encodeURIComponent(category.query)}`}
                className="flex min-w-[150px] flex-col gap-2 rounded-2xl border border-line bg-surface p-4 transition-all hover:-translate-y-0.5 hover:border-tomato/40 hover:shadow-card"
              >
                <span className="text-2xl" aria-hidden="true">{category.icon}</span>
                <span className="text-sm font-bold">{category.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Worth a look</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Featured dishes</h2>
            <p className="mt-2 text-sm text-muted">Illustrative menu items from the sample listings.</p>
          </div>
          <Button asChild variant="ghost"><Link href="/search">Explore menu <ArrowRight size={15} /></Link></Button>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredItems.map((item) => {
            const vendor = state.vendors.find((entry) => entry.id === item.vendorId)!;
            return (
              <Link key={item.id} href={`/vendors/${vendor.slug}`} className="group overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-1 hover:shadow-lift">
                <FoodImage src={item.image} alt={`Sample image of ${item.name}`} className="aspect-[4/3] w-full" />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug">{item.name}</h3>
                    <span className="shrink-0 text-sm font-bold text-tomato">{formatPaise(item.pricePaise)}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted">{vendor.name} · {item.veg ? 'Veg' : 'Non-veg'}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 pb-6 sm:px-6 lg:px-10">
        <div className="overflow-hidden rounded-[28px] bg-ink text-white">
          <div className="grid gap-8 p-8 sm:p-12 lg:grid-cols-[0.8fr_1.2fr] lg:p-14">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#f19b85]">How it works</p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">
                From craving to handoff,<br />without the guesswork.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/65">
                QueueLess keeps the conversation in one place — so you can get on with your day.
              </p>
            </div>
            <ol className="grid gap-4 sm:grid-cols-3">
              {[
                { icon: UtensilsCrossed, title: 'Pick your food', body: 'Browse sample menus, customise your order and add it to a single-vendor cart.' },
                { icon: ChefHat, title: 'Watch it happen', body: 'See acceptance, preparation and pickup milestones as they are recorded.' },
                { icon: ClipboardCheck, title: 'Meet at the handoff', body: 'Share a delivery code at the approved point. No guessing, no repeated calls.' },
              ].map((step, index) => (
                <li key={step.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <div className="flex items-center justify-between">
                    <step.icon size={22} className="text-[#f19b85]" />
                    <span className="font-display text-2xl text-white/25">0{index + 1}</span>
                  </div>
                  <h3 className="mt-5 text-sm font-bold">{step.title}</h3>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/60">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 py-14 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[26px] border border-line bg-surface p-7 sm:flex-row sm:items-center sm:p-9">
          <div className="flex items-start gap-4">
            <Sparkles size={22} className="mt-1 shrink-0 text-tomato" />
            <div>
              <h2 className="font-display text-2xl font-semibold">Ready to try the full journey?</h2>
              <p className="mt-1.5 max-w-xl text-sm text-muted">
                {viewer ? 'Place an order, then use the role switcher in the demo bar to run the vendor and rider steps.' : 'Sign in with the demonstration student account to place an order end to end.'}
              </p>
            </div>
          </div>
          <Button asChild size="lg"><Link href={viewer ? '/explore' : '/login'}>{viewer ? 'Browse vendors' : 'Enter demo'} <ArrowRight size={16} /></Link></Button>
        </div>
      </section>
    </>
  );
}
