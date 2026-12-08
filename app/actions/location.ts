'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

export async function setSelectedLocationAction(locationId: string): Promise<{ ok: true }> {
  const jar = await cookies();
  jar.set('ql_location', locationId, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 });
  revalidatePath('/', 'layout');
  return { ok: true };
}
