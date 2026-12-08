import { SettingsForm } from '@/components/student/settings-form';
import { getViewer } from '@/server/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const viewer = await getViewer();
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6 lg:px-10">
      <p className="text-[11px] font-black uppercase tracking-[0.18em] text-tomato">Account</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Settings</h1>
      <p className="mt-3 text-sm text-muted">Manage the details used for your orders and handoff coordination.</p>
      <div className="mt-8">
        {viewer ? <SettingsForm user={viewer.user} /> : <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">Please sign in to manage settings.</p>}
      </div>
    </div>
  );
}
