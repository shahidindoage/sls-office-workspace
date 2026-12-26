export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** `{ meta }` returned by paginated lists (page size defaults to 25 on the server). */
export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Query string for a params object; skips undefined, null and empty-string values. */
export function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

/** Message for an API error, with the server's field errors appended when it sent any. */
export function apiErrorText(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!(err instanceof ApiError)) return fallback;
  const details = err.details as { fieldErrors?: Record<string, string[]>; formErrors?: string[] } | undefined;
  const extra = [...(details?.formErrors ?? []), ...Object.values(details?.fieldErrors ?? {}).flat()];
  return extra.length > 0 ? `${err.message} — ${extra.join(" ")}` : err.message;
}

interface ApiEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

/**
 * Small fetch wrapper: always sends cookies, unwraps `{ data }`, and turns
 * `{ error: { code, message } }` into an ApiError.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(isFormData ? {} : body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiEnvelope<T>
    | ErrorEnvelope
    | null;

  if (!response.ok) {
    const err = (payload as ErrorEnvelope | null)?.error;
    throw new ApiError(
      response.status,
      err?.code ?? "REQUEST_FAILED",
      err?.message ?? response.statusText ?? "Request failed",
      err?.details,
    );
  }

  return (payload as ApiEnvelope<T> | null)?.data as T;
}

/** For endpoints that return `{ data, meta }` (lists). */
export async function apiFetchWithMeta<T, M = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T; meta?: M }> {
  const { body, headers, ...rest } = options;
  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiEnvelope<T> & { meta?: M }
    | ErrorEnvelope
    | null;

  if (!response.ok) {
    const err = (payload as ErrorEnvelope | null)?.error;
    throw new ApiError(
      response.status,
      err?.code ?? "REQUEST_FAILED",
      err?.message ?? response.statusText ?? "Request failed",
      err?.details,
    );
  }

  const ok = payload as ApiEnvelope<T> & { meta?: M };
  return { data: ok.data, meta: ok.meta };
}
