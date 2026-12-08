const explicit = process.env.NEXT_PUBLIC_APP_MODE;

/** True when both public Supabase values needed by the app are present. */
export function hasSupabaseConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL
    && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/**
 * Demo is the default whenever Supabase credentials are unavailable, so a
 * preview/portfolio deployment always stays functional. Demo mode is labelled
 * in the UI. Production mode is selected when Supabase configuration is
 * present, or explicitly with NEXT_PUBLIC_APP_MODE=production plus credentials.
 */
export const appMode: 'demo' | 'production' =
  explicit === 'demo'
    ? 'demo'
    : hasSupabaseConfig()
      ? 'production'
      : 'demo';

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Production mode requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. ' +
      'Without them the app runs the labelled demo environment.',
    );
  }
  return { url, key };
}

export const isDemo = appMode === 'demo';
