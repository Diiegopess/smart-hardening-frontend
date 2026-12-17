function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

export function parseApiError(err: unknown) {
  if (!err) return { message: 'Unknown error' };
  const error = asRecord(err);
  const response = asRecord(error?.response);
  const data = asRecord(response?.data);
  const nestedError = asRecord(data?.error);
  const message =
    data?.detail ?? nestedError?.message ?? error?.message;
  return {
    message: typeof message === 'string' ? message : 'Unknown error',
  };
}
