export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'BAD_REQUEST',
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function publicError(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error && process.env.NODE_ENV !== 'production') return error.message;
  return 'Something went wrong. Please try again.';
}
