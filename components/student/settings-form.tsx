'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { UserProfile } from '@/lib/types';
import { updateStudentProfileAction } from '@/app/actions/student';
import { signOutAction } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Field, Input, Notice, Switch } from '@/components/ui/primitives';

export function SettingsForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [consent, setConsent] = useState(user.contactConsent);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="rounded-[26px] border border-line bg-surface p-5 shadow-card sm:p-7">
      <h2 className="font-display text-2xl font-semibold">Account details</h2>
      <p className="mt-2 text-[13px] text-muted">Contact details are optional. They are shared with a rider only for an active assignment and only with your consent.</p>
      <div className="mt-6 max-w-lg space-y-5">
        <Field label="Display name"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Email"><Input value={user.email} disabled /></Field>
        <Field label="Contact number (optional)" hint="A masked demo number is used in this environment. A real number would be protected under RLS.">
          <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 …" />
        </Field>
        <div className="flex items-center justify-between gap-5 rounded-2xl border border-line p-4">
          <div><p className="text-sm font-bold">Allow delivery contact</p><p className="mt-1 text-[12px] text-muted">Let the assigned rider contact you about this delivery.</p></div>
          <Switch checked={consent} onChange={setConsent} label="Allow delivery contact" />
        </div>
      </div>
      {feedback ? <Notice className="mt-5">{feedback}</Notice> : null}
      <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <Button disabled={pending} onClick={() => startTransition(async () => {
          const result = await updateStudentProfileAction({ name, phone, contactConsent: consent });
          setFeedback(result.ok ? 'Settings saved.' : result.error);
          router.refresh();
        })}>{pending ? 'Saving…' : 'Save changes'}</Button>
        <form action={signOutAction}><Button type="submit" variant="ghost">Sign out</Button></form>
      </div>
    </div>
  );
}
