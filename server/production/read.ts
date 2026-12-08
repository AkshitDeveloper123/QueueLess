import 'server-only';
import { AppError } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type {
  CampusLocation, DemoState, DeliveryAssignment, Dispute, MenuItem, OpeningSchedule,
  Order, PaymentRecord, Rider, Vendor, Viewer,
} from '@/lib/types';
import { getViewer } from '@/server/auth';
import {
  mapAssignment, mapAuditLog, mapCampus, mapCartItem, mapCategory, mapDispute,
  mapFavourites, mapIdempotency, mapItemOption, mapLocation, mapMenuItem, mapNotification,
  mapOrder, mapPayment, mapProfile, mapRider, mapSchedule, mapSettings,
  mapVendor, mapMembership, sanitizeOrdersForViewer, type DbRow,
} from './mappers';

export type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
export type Filter = { column: string; value: string | number | boolean | null };

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Wrap a Supabase select and turn any error into a loud production failure. */
async function unwrap(result: PromiseLike<QueryResult>, table: string): Promise<DbRow[]> {
  const { data, error } = await result;
  if (error) {
    throw new AppError(
      `Production read failed for ${table.replaceAll('_', ' ')}: ${error.message}`,
      'SUPABASE_ERROR',
      500,
    );
  }
  return Array.isArray(data) ? (data as DbRow[]) : [];
}

export async function selectRows(client: Client, table: string, filters: Filter[] = []): Promise<DbRow[]> {
  let query = client.from(table).select('*');
  for (const filter of filters) {
    query = filter.value === null
      ? query.is(filter.column, null)
      : query.eq(filter.column, filter.value);
  }
  return unwrap(query, table);
}

export async function selectMaybeOne(client: Client, table: string, filters: Filter[]): Promise<DbRow | null> {
  let query = client.from(table).select('*');
  for (const filter of filters) {
    query = filter.value === null
      ? query.is(filter.column, null)
      : query.eq(filter.column, filter.value);
  }
  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new AppError(
      `Production read failed for ${table.replaceAll('_', ' ')}: ${error.message}`,
      'SUPABASE_ERROR',
      500,
    );
  }
  return data && typeof data === 'object' ? (data as DbRow) : null;
}

function groupBy(rows: DbRow[], column: string): Map<string, DbRow[]> {
  const result = new Map<string, DbRow[]>();
  for (const row of rows) {
    const key = String(row[column] ?? '');
    const bucket = result.get(key) ?? [];
    bucket.push(row);
    result.set(key, bucket);
  }
  return result;
}

/* ------------------------------------------------------------------ *
 * Focused loaders used by mutations
 * ------------------------------------------------------------------ */

export async function loadOrder(
  client: Client,
  orderId: string,
  options: { includeOtpCode?: boolean } = {},
): Promise<Order | null> {
  const row = await selectMaybeOne(client, 'orders', [{ column: 'id', value: orderId }]);
  if (!row) return null;
  const [items, events, payments, assignments] = await Promise.all([
    selectRows(client, 'order_items', [{ column: 'order_id', value: orderId }]),
    selectRows(client, 'order_status_events', [{ column: 'order_id', value: orderId }]),
    selectRows(client, 'payments', [{ column: 'order_id', value: orderId }]),
    selectRows(client, 'delivery_assignments', [{ column: 'order_id', value: orderId }]),
  ]);
  return mapOrder(row, { items, events, payments, assignments }, options);
}

export async function loadMenuItem(client: Client, itemId: string): Promise<MenuItem | null> {
  const row = await selectMaybeOne(client, 'menu_items', [{ column: 'id', value: itemId }]);
  if (!row) return null;
  const groups = await selectRows(client, 'option_groups', [{ column: 'menu_item_id', value: itemId }]);
  const options = await Promise.all(
    groups.map((group) => selectRows(client, 'item_options', [{ column: 'group_id', value: String(group.id) }])),
  );
  return mapMenuItem(row, groups, options.flat());
}

export async function loadVendor(client: Client, vendorId: string): Promise<Vendor | null> {
  const [row, categories] = await Promise.all([
    selectMaybeOne(client, 'vendors', [{ column: 'id', value: vendorId }]),
    selectRows(client, 'menu_categories', [{ column: 'vendor_id', value: vendorId }]),
  ]);
  return row ? mapVendor(row, categories) : null;
}

export async function loadRider(client: Client, riderId: string): Promise<Rider | null> {
  const row = await selectMaybeOne(client, 'riders', [{ column: 'id', value: riderId }]);
  return row ? mapRider(row) : null;
}

export async function loadCampusLocation(client: Client, locationId: string): Promise<CampusLocation | null> {
  const [row, handoffs] = await Promise.all([
    selectMaybeOne(client, 'campus_locations', [{ column: 'id', value: locationId }]),
    selectRows(client, 'handoff_points', [{ column: 'location_id', value: locationId }]),
  ]);
  return row ? mapLocation(row, handoffs) : null;
}

export async function loadAssignment(client: Client, assignmentId: string): Promise<DeliveryAssignment | null> {
  const row = await selectMaybeOne(client, 'delivery_assignments', [{ column: 'id', value: assignmentId }]);
  return row ? mapAssignment(row) : null;
}

export async function loadPayment(client: Client, orderId: string): Promise<PaymentRecord | null> {
  const rows = await selectRows(client, 'payments', [{ column: 'order_id', value: orderId }]);
  return rows.length ? mapPayment(rows[0], orderId) : null;
}

export async function loadDispute(client: Client, disputeId: string): Promise<Dispute | null> {
  const row = await selectMaybeOne(client, 'disputes', [{ column: 'id', value: disputeId }]);
  return row ? mapDispute(row) : null;
}

export async function loadVendorSchedule(client: Client, vendorId: string): Promise<OpeningSchedule> {
  const row = await selectMaybeOne(client, 'vendors', [{ column: 'id', value: vendorId }]);
  if (!row) throw new AppError('Vendor not found.', 'NOT_FOUND', 404);
  return mapSchedule(row.schedule ?? row.opening_schedule);
}

/* ------------------------------------------------------------------ *
 * Full state assembly (RLS decides what each viewer can see)
 * ------------------------------------------------------------------ */

interface Datasets {
  campuses: DbRow[];
  locations: DbRow[];
  handoffs: DbRow[];
  profiles: DbRow[];
  memberships: DbRow[];
  riders: DbRow[];
  vendors: DbRow[];
  categories: DbRow[];
  menuItems: DbRow[];
  optionGroups: DbRow[];
  itemOptions: DbRow[];
  carts: DbRow[];
  favourites: DbRow[];
  orders: DbRow[];
  orderItems: DbRow[];
  events: DbRow[];
  payments: DbRow[];
  assignments: DbRow[];
  notifications: DbRow[];
  auditLogs: DbRow[];
  disputes: DbRow[];
  idempotencyKeys: DbRow[];
  settings: DbRow[];
}

async function loadDatasets(client: Client, viewer: Viewer | null): Promise<Datasets> {
  const userId = viewer?.user.id ?? '';
  const [campuses, locations, handoffs, profiles, memberships, riders, vendors,
    categories, menuItems, optionGroups, itemOptions, carts, favourites, orders,
    orderItems, events, payments, assignments, notifications, auditLogs, disputes,
    idempotencyKeys, settings] = await Promise.all([
    selectRows(client, 'campuses'),
    selectRows(client, 'campus_locations'),
    selectRows(client, 'handoff_points'),
    selectRows(client, 'profiles'),
    selectRows(client, 'vendor_memberships'),
    selectRows(client, 'riders'),
    selectRows(client, 'vendors'),
    selectRows(client, 'menu_categories'),
    selectRows(client, 'menu_items'),
    selectRows(client, 'option_groups'),
    selectRows(client, 'item_options'),
    userId ? selectRows(client, 'cart_items', [{ column: 'cart_user_id', value: userId }]) : Promise.resolve([] as DbRow[]),
    userId ? selectRows(client, 'favourites', [{ column: 'user_id', value: userId }]) : Promise.resolve([] as DbRow[]),
    selectRows(client, 'orders'),
    selectRows(client, 'order_items'),
    selectRows(client, 'order_status_events'),
    selectRows(client, 'payments'),
    selectRows(client, 'delivery_assignments'),
    userId ? selectRows(client, 'notifications', [{ column: 'user_id', value: userId }]) : Promise.resolve([] as DbRow[]),
    // Audit logs, disputes and platform settings are restricted to admins by RLS;
    // for everyone else these selects simply return zero rows.
    selectRows(client, 'audit_logs'),
    selectRows(client, 'disputes'),
    selectRows(client, 'idempotency_keys'),
    selectRows(client, 'platform_settings'),
  ]);
  return {
    campuses, locations, handoffs, profiles, memberships, riders, vendors,
    categories, menuItems, optionGroups, itemOptions, carts, favourites, orders,
    orderItems, events, payments, assignments, notifications, auditLogs, disputes,
    idempotencyKeys, settings,
  };
}

export async function readProductionState(): Promise<DemoState> {
  // getViewer() uses the same request-scoped Supabase client semantics, so the
  // id we scope carts/favourites/notifications by is the authenticated profile.
  const [client, viewer] = await Promise.all([createSupabaseServerClient(), getViewer()]);
  const data = await loadDatasets(client, viewer);

  const groupsByItem = groupBy(data.optionGroups, 'menu_item_id');
  const categoriesByVendor = groupBy(data.categories, 'vendor_id');
  const handoffsByLocation = groupBy(data.handoffs, 'location_id');
  const cartsByUser = groupBy(data.carts, 'cart_user_id');
  const favouritesByUser = groupBy(data.favourites, 'user_id');
  const relation = { items: data.orderItems, events: data.events, payments: data.payments, assignments: data.assignments };

  const orders = sanitizeOrdersForViewer(
    data.orders.map((row) => mapOrder(row, relation, { includeOtpCode: false })),
    viewer,
  );

  const carts: DemoState['carts'] = {};
  for (const [userId, rows] of cartsByUser) carts[userId] = rows.map(mapCartItem);

  const favourites: DemoState['favourites'] = {};
  for (const [userId, rows] of favouritesByUser) favourites[userId] = mapFavourites(rows);

  const seededAt = data.settings.map((row) => String(row.updated_at ?? row.created_at ?? '')).filter(Boolean).sort()[0]
    ?? orders.map((order) => order.createdAt).sort()[0]
    ?? new Date(0).toISOString();

  return {
    version: 1,
    seededAt,
    campuses: data.campuses.map(mapCampus),
    locations: data.locations.map((row) => mapLocation(row, handoffsByLocation.get(String(row.id)) ?? [])),
    users: data.profiles.map(mapProfile),
    memberships: data.memberships.map(mapMembership),
    riders: data.riders.map(mapRider),
    vendors: data.vendors.map((row) => mapVendor(row, categoriesByVendor.get(String(row.id)) ?? [])),
    menuItems: data.menuItems.map((row) =>
      mapMenuItem(row, groupsByItem.get(String(row.id)) ?? [], data.itemOptions)),
    carts,
    favourites,
    orders,
    assignments: data.assignments.map(mapAssignment),
    notifications: data.notifications.map(mapNotification),
    auditLogs: data.auditLogs.map(mapAuditLog),
    disputes: data.disputes.map(mapDispute),
    idempotencyKeys: mapIdempotency(data.idempotencyKeys),
    settings: mapSettings(data.settings),
  };
}

/** Compatibility helper for admin/audit surfaces that map option rows directly. */
export const mapItemOptionRow = mapItemOption;
export const mapCategoryRow = mapCategory;
