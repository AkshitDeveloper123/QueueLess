import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function AccessDenied({ area }: { area: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-warm text-tomato"><ShieldAlert size={24} /></div>
      <h1 className="mt-5 font-display text-3xl font-semibold">Access restricted</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">Your account does not have permission to open the {area}. Permissions are enforced by the server, not just the interface.</p>
      <Button asChild className="mt-6"><Link href="/">Back to QueueLess</Link></Button>
    </div>
  );
}
