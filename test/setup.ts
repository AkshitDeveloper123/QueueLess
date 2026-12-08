import { vi } from 'vitest';

const state = vi.hoisted(() => {
  const entries = new Map<string, { name: string; value: string }>();
  return { entries };
});

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get(name: string) {
      const entry = state.entries.get(name);
      return entry ? { name, value: entry.value } : undefined;
    },
    getAll() {
      return [...state.entries.values()];
    },
    set(name: string, value: string) {
      state.entries.set(name, { name, value });
    },
    delete(name: string) {
      state.entries.delete(name);
    },
  }),
}));

process.env.DEMO_SESSION_SECRET ??= 'test-demo-session-secret';
process.env.NEXT_PUBLIC_APP_MODE ??= 'demo';

export const testCookies = state.entries;
