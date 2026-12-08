export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function runAction<T>(operation: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await operation() };
  } catch (error) {
    const { publicError } = await import('@/lib/errors');
    return { ok: false, error: publicError(error) };
  }
}
