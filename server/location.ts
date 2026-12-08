import 'server-only';
import { cookies } from 'next/headers';
import type { CampusLocation } from '@/lib/types';
import { getState } from './data';

export async function getSelectedLocation(): Promise<CampusLocation> {
  const state = await getState();
  const jar = await cookies();
  const id = jar.get('ql_location')?.value ?? 'loc_bh2';
  return state.locations.find((location) => location.id === id && location.active) ?? state.locations[0];
}
