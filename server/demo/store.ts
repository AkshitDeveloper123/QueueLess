import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { DemoState } from '@/lib/types';
import { createSeedState, SEED_TIMESTAMP } from './seed';

const configuredDataDir = process.env.DEMO_DATA_DIR?.trim();
const DATA_DIR = configuredDataDir ? path.resolve(configuredDataDir) : path.join(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'demo-state.json');

/**
 * Vercel has no shared writable filesystem, so demo mutations are carried in a
 * signed, compressed cookie overlay instead of process memory. This keeps the
 * whole demo flow working across cold starts and separate serverless instances.
 * Local Node deployments keep the durable .data/demo-state.json behaviour.
 */
export const useCookieState =
  process.env.DEMO_COOKIE_STATE === '1'
  || Boolean(process.env.VERCEL && !configuredDataDir);

let persistenceEnabled =
  !useCookieState
  && process.env.DEMO_DISABLE_PERSISTENCE !== '1'
  && !(process.env.VERCEL && !configuredDataDir);

let persistenceNoticeShown = false;

function disablePersistence(error: unknown): void {
  persistenceEnabled = false;
  if (persistenceNoticeShown) return;
  persistenceNoticeShown = true;
  console.warn(
    '[demo-store] Persistent demo state is unavailable; using in-memory state for this process. ' +
    'Demo changes will be lost when the server restarts.',
    error,
  );
}

type Store = { state: DemoState | null; writeChain: Promise<void> };
const globalStore = globalThis as typeof globalThis & { __queueLessDemoStore?: Store };
const store: Store = globalStore.__queueLessDemoStore ?? { state: null, writeChain: Promise.resolve() };
globalStore.__queueLessDemoStore = store;

async function load(): Promise<DemoState> {
  if (store.state) return store.state;
  if (persistenceEnabled) {
    try {
      const raw = await readFile(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.version === 1 && Array.isArray(parsed.orders)) {
        store.state = parsed;
        return parsed;
      }
    } catch {
      // No persisted state yet — seed a clean demonstration environment.
    }
  }
  store.state = createSeedState();
  await persist(store.state);
  return store.state;
}

async function persist(state: DemoState): Promise<void> {
  if (!persistenceEnabled) return;
  store.writeChain = store.writeChain.then(async () => {
    if (!persistenceEnabled) return;
    try {
      await mkdir(DATA_DIR, { recursive: true });
      const tempFile = `${STATE_FILE}.tmp`;
      await writeFile(tempFile, JSON.stringify(state, null, 2), 'utf8');
      await rename(tempFile, STATE_FILE);
    } catch (error) {
      // A read-only or full filesystem must not take down every request.
      disablePersistence(error);
    }
  });
  await store.writeChain;
}

/* -------------------------------------------------------------------------- */
/* Cookie overlay (Vercel demo mode)                                          */
/* -------------------------------------------------------------------------- */

const STATE_COOKIE_PREFIX = 'ql_ds1_';
const STATE_COOKIE_CHUNK = 2800;
const STATE_COOKIE_MAX_CHUNKS = 10;

type ArrayStateKey =
  | 'campuses' | 'locations' | 'users' | 'memberships' | 'riders' | 'vendors'
  | 'menuItems' | 'orders' | 'assignments' | 'notifications' | 'auditLogs' | 'disputes';

type RecordStateKey = 'carts' | 'favourites' | 'idempotencyKeys';

const ARRAY_KEYS: ArrayStateKey[] = [
  'campuses', 'locations', 'users', 'memberships', 'riders', 'vendors',
  'menuItems', 'orders', 'assignments', 'notifications', 'auditLogs', 'disputes',
];

const RECORD_KEYS: RecordStateKey[] = ['carts', 'favourites', 'idempotencyKeys'];

type ArrayDelta = { ids: string[]; set: Record<string, unknown> };
type RecordDelta = { keys: string[]; set: Record<string, unknown> };

export type DemoPatch = {
  v: 1;
  base: string;
  arrays: Partial<Record<ArrayStateKey, ArrayDelta>>;
  records: Partial<Record<RecordStateKey, RecordDelta>>;
  settings?: DemoState['settings'];
  version?: DemoState['version'];
  seededAt?: DemoState['seededAt'];
};

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Compute the smallest top-level delta between the fixed seed and live state. */
export function diffDemoState(base: DemoState, next: DemoState): DemoPatch {
  const patch: DemoPatch = {
    v: 1,
    base: base.seededAt,
    arrays: {},
    records: {},
  };

  for (const key of ARRAY_KEYS) {
    const before = base[key] as Array<{ id: string }>;
    const after = next[key] as Array<{ id: string }>;
    const beforeById = new Map(before.map((entry) => [entry.id, entry]));
    const set: Record<string, unknown> = {};
    for (const entry of after) {
      const prior = beforeById.get(entry.id);
      if (!prior || !sameJson(prior, entry)) set[entry.id] = entry;
    }
    const ids = after.map((entry) => entry.id);
    const beforeIds = before.map((entry) => entry.id);
    const orderChanged = ids.length !== beforeIds.length || ids.some((id, index) => id !== beforeIds[index]);
    if (Object.keys(set).length || orderChanged) patch.arrays[key] = { ids, set };
  }

  for (const key of RECORD_KEYS) {
    const before = base[key] as Record<string, unknown>;
    const after = next[key] as Record<string, unknown>;
    const set: Record<string, unknown> = {};
    for (const [entryKey, value] of Object.entries(after)) {
      if (!sameJson(before[entryKey], value)) set[entryKey] = value;
    }
    const keys = Object.keys(after);
    const keysChanged = keys.length !== Object.keys(before).length || keys.some((entryKey) => !(entryKey in before));
    if (Object.keys(set).length || keysChanged) patch.records[key] = { keys, set };
  }

  if (next.version !== base.version) patch.version = next.version;
  if (next.seededAt !== base.seededAt) patch.seededAt = next.seededAt;
  if (!sameJson(base.settings, next.settings)) patch.settings = next.settings;
  return patch;
}

/** Apply a delta to a deterministic base seed. */
export function applyDemoPatch(base: DemoState, patch: DemoPatch): DemoState {
  if (patch.v !== 1 || patch.base !== base.seededAt) return structuredClone(base);
  const state = structuredClone(base);

  for (const key of ARRAY_KEYS) {
    const delta = patch.arrays[key];
    if (!delta) continue;
    const byId = new Map((state[key] as Array<{ id: string }>).map((entry) => [entry.id, entry as unknown]));
    for (const [id, value] of Object.entries(delta.set ?? {})) byId.set(id, value);
    (state as unknown as Record<string, unknown>)[key] = delta.ids
      .map((id) => byId.get(id))
      .filter((entry): entry is unknown => Boolean(entry));
  }

  for (const key of RECORD_KEYS) {
    const delta = patch.records[key];
    if (!delta) continue;
    const nextRecord: Record<string, unknown> = {};
    for (const entryKey of delta.keys ?? []) {
      if (entryKey in (state[key] as Record<string, unknown>)) {
        nextRecord[entryKey] = (state[key] as Record<string, unknown>)[entryKey];
      }
    }
    Object.assign(nextRecord, delta.set ?? {});
    (state as unknown as Record<string, unknown>)[key] = nextRecord;
  }

  if (patch.version !== undefined) state.version = patch.version;
  if (patch.seededAt !== undefined) state.seededAt = patch.seededAt;
  if (patch.settings !== undefined) state.settings = patch.settings;
  return state;
}

function isDemoPatch(value: unknown): value is DemoPatch {
  if (typeof value !== 'object' || value === null) return false;
  const patch = value as Partial<DemoPatch>;
  return patch.v === 1 && typeof patch.base === 'string'
    && typeof patch.arrays === 'object' && patch.arrays !== null
    && typeof patch.records === 'object' && patch.records !== null;
}

function stateSecret(): string {
  return process.env.DEMO_STATE_SECRET?.trim()
    || process.env.DEMO_SESSION_SECRET
    || 'insecure-local-demo-only-secret';
}

function encodePatch(patch: DemoPatch): string[] | null {
  const json = JSON.stringify(patch);
  const payload = gzipSync(Buffer.from(json, 'utf8'), { level: 9 }).toString('base64url');
  const signature = createHmac('sha256', stateSecret()).update(payload).digest('base64url');
  const token = `${payload}.${signature}`;
  const chunks: string[] = [];
  for (let index = 0; index < token.length; index += STATE_COOKIE_CHUNK) {
    chunks.push(token.slice(index, index + STATE_COOKIE_CHUNK));
  }
  if (chunks.length > STATE_COOKIE_MAX_CHUNKS) {
    console.warn('[demo-store] Demo state cookie is too large; skipping persistence for this change.');
    return null;
  }
  return chunks;
}

function decodePatch(parts: Array<{ index: number; value: string }>): DemoPatch | null {
  if (!parts.length || parts.some((part, index) => part.index !== index)) return null;
  const token = parts.map((part) => part.value).join('');
  const separator = token.lastIndexOf('.');
  if (separator < 1) return null;
  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = createHmac('sha256', stateSecret()).update(payload).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const json = gunzipSync(Buffer.from(payload, 'base64url')).toString('utf8');
    const parsed: unknown = JSON.parse(json);
    return isDemoPatch(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function chunkParts(entries: Array<{ name: string; value: string }>): Array<{ index: number; value: string }> {
  return entries
    .map((entry) => ({
      index: Number(entry.name.slice(STATE_COOKIE_PREFIX.length)),
      value: entry.value,
    }))
    .filter((entry) => Number.isInteger(entry.index) && entry.index >= 0)
    .sort((a, b) => a.index - b.index);
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  };
}

function cookieBase(): DemoState {
  return createSeedState(new Date(SEED_TIMESTAMP));
}

async function readCookieState(): Promise<DemoState> {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  const parts = chunkParts(jar.getAll().filter((entry) => entry.name.startsWith(STATE_COOKIE_PREFIX)));
  const patch = decodePatch(parts);
  const base = cookieBase();
  return patch ? applyDemoPatch(base, patch) : structuredClone(base);
}

async function writeCookiePatch(patch: DemoPatch): Promise<void> {
  const chunks = encodePatch(patch);
  if (!chunks) return;
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  chunks.forEach((value, index) => jar.set(`${STATE_COOKIE_PREFIX}${index}`, value, cookieOptions()));
  for (const entry of jar.getAll()) {
    if (!entry.name.startsWith(STATE_COOKIE_PREFIX)) continue;
    const index = Number(entry.name.slice(STATE_COOKIE_PREFIX.length));
    if (!Number.isInteger(index) || index >= chunks.length) jar.delete(entry.name);
  }
}

async function clearCookieState(): Promise<void> {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  for (const entry of jar.getAll()) {
    if (entry.name.startsWith(STATE_COOKIE_PREFIX)) jar.delete(entry.name);
  }
}

function capCookieState(state: DemoState): void {
  if (state.notifications.length > 40) state.notifications.length = 40;
  if (state.auditLogs.length > 60) state.auditLogs.length = 60;
}

async function mutateCookieState<T>(mutation: (state: DemoState) => T | Promise<T>): Promise<T> {
  const base = cookieBase();
  const state = await readCookieState();
  const result = await mutation(state);
  capCookieState(state);
  await writeCookiePatch(diffDemoState(base, state));
  return result;
}

/* -------------------------------------------------------------------------- */

export async function readDemoState(): Promise<DemoState> {
  if (useCookieState) return readCookieState();
  const state = await load();
  return structuredClone(state);
}

export async function mutateDemoState<T>(mutation: (state: DemoState) => T | Promise<T>): Promise<T> {
  if (useCookieState) return mutateCookieState(mutation);
  const state = await load();
  const result = await mutation(state);
  await persist(state);
  return result;
}

export async function resetDemoState(): Promise<DemoState> {
  if (useCookieState) {
    await clearCookieState();
    return structuredClone(cookieBase());
  }
  const fresh = createSeedState();
  store.state = fresh;
  await persist(fresh);
  return structuredClone(fresh);
}
