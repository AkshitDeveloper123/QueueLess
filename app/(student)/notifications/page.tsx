import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { markNotificationsReadAction } from '@/app/actions/student';
import { EmptyState } from '@/components/ui/primitives';
import { getViewer } from '@/server/auth';
import { getState } from '@/server/data';
import { formatDateTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const [state, viewer] = await Promise.all([getState(), getViewer()]);
  const notes = viewer ? state.notifications.filter((note) => note.userId === viewer.user.id) : [];

  return (
    <div className="mx-auto max-w-[820px] px-4 py-10 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Updates</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Notifications</h1>
        </div>
        {notes.some((note) => !note.read) ? (
          <form action={async () => { 'use server'; await markNotificationsReadAction(); }}>
            <button type="submit" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold hover:border-ink/25"><CheckCheck size={14} /> Mark all read</button>
          </form>
        ) : null}
      </div>
      <div className="mt-8 space-y-3">
        {notes.map((note) => (
          <article key={note.id} className={`rounded-2xl border bg-surface p-4 ${note.read ? 'border-line' : 'border-tomato/30 bg-[#fffaf7]'}`}>
            <div className="flex items-start gap-3">
              <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${note.read ? 'bg-line' : 'bg-tomato'}`} />
              <div className="flex-1">
                <p className="text-sm font-bold">{note.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{note.body}</p>
                <p className="mt-2 text-[11px] text-muted">{formatDateTime(note.createdAt)}</p>
                {note.orderId ? <Link href={`/orders/${note.orderId}`} className="mt-2 inline-block text-xs font-bold text-tomato hover:underline">View order →</Link> : null}
              </div>
            </div>
          </article>
        ))}
        {!notes.length ? <EmptyState icon={<Bell size={20} />} title="You are all caught up" description="Order updates and delivery milestones will appear here." /> : null}
      </div>
    </div>
  );
}
