import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';
import { Brand } from '@/components/brand';
import { appMode } from '@/lib/config';
import { DEMO_IDENTITIES } from '@/server/demo/seed';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <div className="mx-auto grid min-h-[75vh] max-w-[1100px] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
      <div>
        <Brand />
        <h1 className="mt-8 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Welcome back to campus food.</h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
          Sign in to place orders, follow your food and meet your rider at the right handoff point.
        </p>
        <div className="mt-8 hidden space-y-3 lg:block">
          {['One vendor per order — no confusing split preparation.', 'Approved handoff points, never a guessed doorstep.', 'Verified milestones instead of repeated phone calls.'].map((line) => (
            <p key={line} className="flex items-start gap-2 text-[13px] text-ink-soft"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-tomato" />{line}</p>
          ))}
        </div>
      </div>
      <div className="rounded-[26px] border border-line bg-surface p-5 shadow-card sm:p-8">
        <h2 className="font-display text-2xl font-semibold">Sign in</h2>
        <p className="mt-1.5 text-[13px] text-muted">Choose an entry point below or use your credentials.</p>
        <div className="mt-6"><AuthForm mode={appMode} identities={DEMO_IDENTITIES} /></div>
        {appMode === 'demo' ? <p className="mt-6 text-center text-xs text-muted">This is a demonstration environment. <Link href="/about" className="font-bold text-tomato hover:underline">Learn more</Link></p> : null}
      </div>
    </div>
  );
}
