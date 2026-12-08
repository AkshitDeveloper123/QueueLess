import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { appMode } from '@/lib/config';
import { AppError } from '@/lib/errors';
import type { Role } from '@/lib/types';
import type { VendorCapability } from '@/lib/state-machine';
import { vendorRoleCan } from '@/lib/state-machine';
import type { Viewer } from '@/lib/types';
import { getState } from './data';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const DEMO_COOKIE = 'ql_demo_session';

function demoSecret(): string {
  return process.env.DEMO_SESSION_SECRET ?? 'insecure-local-demo-only-secret';
}

function sign(userId: string): string {
  return createHmac('sha256', demoSecret()).update(userId).digest('hex');
}

export async function setDemoSession(userId: string): Promise<void> {
  if (appMode !== 'demo') throw new AppError('Role switching is only available in demonstration mode.', 'FORBIDDEN', 403);
  const state = await getState();
  const user = state.users.find((entry) => entry.id === userId);
  if (!user?.active) throw new AppError('That demonstration identity is unavailable.', 'FORBIDDEN', 403);
  const jar = await cookies();
  jar.set(DEMO_COOKIE, `${userId}.${sign(userId)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  if (appMode === 'production') {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
}

export async function getViewer(): Promise<Viewer | null> {
  if (appMode === 'demo') {
    const jar = await cookies();
    const raw = jar.get(DEMO_COOKIE)?.value;
    if (!raw) return null;
    const [userId, signature] = raw.split('.');
    if (!userId || !signature) return null;
    const expected = sign(userId);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const state = await getState();
    const user = state.users.find((entry) => entry.id === userId && entry.active);
    if (!user) return null;
    return {
      user,
      memberships: state.memberships.filter((entry) => entry.userId === user.id && entry.active),
      rider: state.riders.find((entry) => entry.userId === user.id && entry.active),
      mode: 'demo',
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const subject = claimsData?.claims?.sub;
  if (!subject) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('auth_user_id', subject)
    .maybeSingle();
  if (!profile || !profile.active) return null;
  const { data: memberships } = await supabase
    .from('vendor_memberships')
    .select('*')
    .eq('user_id', profile.id)
    .eq('active', true);
  const { data: rider } = await supabase
    .from('riders')
    .select('*')
    .eq('user_id', profile.id)
    .maybeSingle();
  return { user: profile as Viewer['user'], memberships: (memberships ?? []) as Viewer['memberships'], rider: rider as Viewer['rider'], mode: 'production' };
}

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new AppError('Please sign in to continue.', 'UNAUTHENTICATED', 401);
  return viewer;
}

export function requireRole(viewer: Viewer, ...roles: Role[]): void {
  if (!roles.includes(viewer.user.role)) {
    throw new AppError('You do not have permission to perform this action.', 'FORBIDDEN', 403);
  }
}

export function requireStudent(viewer: Viewer): void {
  requireRole(viewer, 'student');
}

export function requireAdmin(viewer: Viewer): void {
  requireRole(viewer, 'admin');
}

export function requireVendorAccess(
  viewer: Viewer,
  vendorId: string,
  capability: VendorCapability,
): void {
  requireRole(viewer, 'vendor_staff', 'admin');
  if (viewer.user.role === 'admin') return;
  const membership = viewer.memberships.find((entry) => entry.vendorId === vendorId && entry.active);
  if (!membership || !vendorRoleCan(membership.role, capability)) {
    throw new AppError('You do not have permission to manage this vendor.', 'FORBIDDEN', 403);
  }
}

export function requireRiderAccess(viewer: Viewer, riderId: string): void {
  requireRole(viewer, 'rider');
  if (viewer.rider?.id !== riderId) {
    throw new AppError('This delivery is not assigned to you.', 'FORBIDDEN', 403);
  }
}
