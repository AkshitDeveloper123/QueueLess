import { RotateCcw } from 'lucide-react';
import { appMode } from '@/lib/config';
import { getViewer } from '@/server/auth';
import { DEMO_IDENTITIES } from '@/server/demo/seed';
import { resetDemoAction } from '@/app/actions/auth';
import { RoleSwitcher } from './role-switcher';

export async function DemoBar() {
  if (appMode !== 'demo') return null;
  const viewer = await getViewer();
  return (
    <div className="relative z-40 border-b border-ink/10 bg-ink text-white">
      <div className="mx-auto flex min-h-9 max-w-[1400px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="rounded-full bg-tomato px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em]">Demo</span>
          <p className="text-[11px] leading-snug text-white/75">
            Sample data · sample vendors · no real businesses connected
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RoleSwitcher identities={DEMO_IDENTITIES} currentUserId={viewer?.user.id} />
          <form action={async () => { 'use server'; await resetDemoAction(); }}>
            <button
              type="submit"
              title="Restore the initial demonstration state"
              data-testid="demo-reset"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 px-3 text-[11px] font-bold text-white/80 transition-colors hover:bg-white/10"
            >
              <RotateCcw size={12} /> Reset
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
