/** Any failed call, with the message the server wrote for people to read. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const offline = () => new ApiError(0, 'offline', 'The store server could not be reached. Check your connection and try again.');

export function toApiError(status: number, body: unknown): ApiError {
  const e = (body as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null | undefined)?.error;
  return new ApiError(status, e?.code ?? 'unknown', e?.message ?? 'Something went wrong. Please try again.', e?.fields);
}

export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
