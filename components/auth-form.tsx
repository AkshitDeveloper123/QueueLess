'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, GraduationCap, LockKeyhole, Shield, Store, Bike, UserCog } from 'lucide-react';
import type { DemoIdentity } from '@/lib/types';
import { signInAs } from '@/app/actions/auth';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const iconFor = { student: GraduationCap, vendor: Store, rider: Bike, admin: UserCog };

export function AuthForm({ mode, identities, variant = 'login' }: {
  mode: 'demo' | 'production';
  identities: DemoIdentity[];
  variant?: 'login' | 'signup';
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  function demoSignIn(userId: string) {
    setError(null);
    startTransition(async () => {
      const result = await signInAs(userId);
      if (result.ok) router.push(result.data.redirectTo);
      else setError(result.error);
      router.refresh();
    });
  }

  function submitCredentials(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        if (variant === 'signup') {
          const result = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
          if (result.error) throw result.error;
        } else {
          const result = await supabase.auth.signInWithPassword({ email, password });
          if (result.error) throw result.error;
        }
        router.push('/');
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Authentication failed.');
      }
    });
  }

  if (mode === 'demo') {
    return (
      <div>
        <Notice tone="warn" className="mb-6">
          Demonstration sign-in only. These accounts exist in an isolated local data store. Vendor, rider and admin roles are available through the demo bar on every page.
        </Notice>
        <div className="grid gap-2.5">
          {identities.map((identity) => {
            const Icon = iconFor[identity.icon];
            return (
              <button
                key={identity.key}
                type="button"
                disabled={pending}
                onClick={() => demoSignIn(identity.userId)}
                className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-tomato/40 hover:shadow-card disabled:opacity-50"
              >
                <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl', identity.icon === 'student' ? 'bg-sage text-sage-deep' : identity.icon === 'vendor' ? 'bg-[#f6e2dc] text-tomato' : 'bg-warm text-ink')}>
                  <Icon size={19} />
                </span>
                <span className="flex-1"><span className="block text-sm font-bold">{identity.label}</span><span className="block text-[11px] text-muted">{identity.description}</span></span>
                <ArrowRight size={16} className="text-muted transition-transform group-hover:translate-x-1 group-hover:text-tomato" />
              </button>
            );
          })}
        </div>
        {error ? <Notice tone="error" className="mt-4">{error}</Notice> : null}
      </div>
    );
  }

  return (
    <form onSubmit={submitCredentials} className="space-y-4">
      {variant === 'signup' ? <Field label="Full name"><Input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></Field> : null}
      <Field label="Email"><Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@college.edu" /></Field>
      <Field label="Password" hint={variant === 'signup' ? 'Use at least 8 characters.' : undefined}>
        <Input type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={variant === 'signup' ? 'new-password' : 'current-password'} />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? 'Please wait…' : variant === 'signup' ? 'Create account' : 'Sign in'}</Button>
      <p className="flex items-center justify-center gap-2 pt-2 text-center text-[11px] text-muted"><LockKeyhole size={13} /> Authenticated through Supabase Auth with verified server-side sessions.</p>
      <p className="text-center text-xs text-muted">
        {variant === 'signup' ? <>Already registered? <Link href="/login" className="font-bold text-tomato hover:underline">Sign in</Link></> : <>New here? <Link href="/signup" className="font-bold text-tomato hover:underline">Create an account</Link></>}
      </p>
      <p className="flex items-center justify-center gap-2 pt-2 text-[11px] text-muted"><Shield size={13} /> Administrator access is granted only through a trusted provisioning process.</p>
    </form>
  );
}
