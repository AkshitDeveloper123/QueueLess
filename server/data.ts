import 'server-only';
import { appMode } from '@/lib/config';
import type { DemoState } from '@/lib/types';
import { readDemoState } from './demo/store';
import { readProductionState } from './production/read';

/**
 * Mode-agnostic read entry point for Server Components. There is deliberately
 * no fallback: demo mode reads the labelled demo store, production mode reads
 * Supabase and throws on any database error.
 */
export async function getState(): Promise<DemoState> {
  return appMode === 'demo' ? readDemoState() : readProductionState();
}

/** Alias for callers that prefer a domain-oriented name. */
export const getDomainState = getState;
