import { SearchBrowser } from '@/components/student/search-browser';
import { getState } from '@/server/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search food' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const state = await getState();
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Discover</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Find something good</h1>
      <p className="mt-3 text-sm text-muted">Search the sample menus across all demonstration vendors.</p>
      <div className="mt-8">
        <SearchBrowser items={state.menuItems} vendors={state.vendors} initialQuery={q} nowIso={new Date().toISOString()} />
      </div>
    </div>
  );
}
