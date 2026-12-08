import { AuthForm } from '@/components/auth-form';
import { Brand } from '@/components/brand';
import { appMode } from '@/lib/config';
import { DEMO_IDENTITIES } from '@/server/demo/seed';
import { Notice } from '@/components/ui/primitives';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create account' };

export default function SignupPage() {
  return (
    <div className="mx-auto grid min-h-[75vh] max-w-[1100px] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
      <div>
        <Brand />
        <h1 className="mt-8 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Join the shorter queue.</h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
          Create a student account to browse menus, save favourites and track every order from kitchen to handoff.
        </p>
      </div>
      <div className="rounded-[26px] border border-line bg-surface p-5 shadow-card sm:p-8">
        <h2 className="font-display text-2xl font-semibold">Create your account</h2>
        <p className="mt-1.5 text-[13px] text-muted">Student registration for the NIT Jalandhar campus.</p>
        <div className="mt-6">
          {appMode === 'demo' ? (
            <>
              <Notice tone="warn" className="mb-5">Sign-up is disabled in the demonstration environment. Choose a sample identity below to explore every role.</Notice>
              <AuthForm mode={appMode} identities={DEMO_IDENTITIES} variant="signup" />
            </>
          ) : <AuthForm mode={appMode} identities={DEMO_IDENTITIES} variant="signup" />}
        </div>
      </div>
    </div>
  );
}
