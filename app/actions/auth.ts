'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { appMode } from '@/lib/config';
import { roleHome } from '@/lib/state-machine';
import { clearSession, getViewer, setDemoSession } from '@/server/auth';
import { resetDemo } from '@/server/services';
import { runAction, type ActionResult } from './result';

export async function signInAs(userId: string): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction(async () => {
    if (appMode !== 'demo') throw new Error('Role switching is only available in demonstration mode.');
    await setDemoSession(userId);
    const viewer = await getViewer();
    const redirectTo = viewer ? roleHome(viewer.user.role) : '/';
    revalidatePath('/', 'layout');
    return { redirectTo };
  });
}

export async function signOutAction(): Promise<void> {
  await clearSession();
  revalidatePath('/', 'layout');
  redirect('/login');
}

export async function resetDemoAction(): Promise<ActionResult> {
  return runAction(async () => {
    if (appMode !== 'demo') throw new Error('Demo reset is unavailable in production mode.');
    const viewer = await getViewer();
    if (!viewer) throw new Error('Please sign in before resetting the demonstration data.');
    await resetDemo();
    revalidatePath('/', 'layout');
  });
}
