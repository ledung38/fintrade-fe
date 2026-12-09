import { env } from "@/config/env";

export type QueryParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | QueryParamValue[]
  | { [key: string]: QueryParamValue };

export type QueryParams = Record<string, QueryParamValue>;

/**
 * Array serialization formats for query strings:
 * - "repeat" (default, standard REST/Spring/FastAPI/Go): ?ids=1&ids=2
 * - "comma": ?ids=1,2
 * - "brackets" (PHP/Rails/Express): ?ids[]=1&ids[]=2
 * - "indices" (qs/Strapi/PHP): ?ids[0]=1&ids[1]=2
 */
export type ArrayQueryFormat = "repeat" | "comma" | "brackets" | "indices";

export class ServerFetchError extends Error {
  readonly status: number;
  readonly statusText: string;
  readonly url: string;
  readonly body: unknown;

  constructor(options: {
    message: string;
    status: number;
    statusText: string;
    url: string;
    body?: unknown;
  }) {
    super(options.message);
    this.name = "ServerFetchError";
    this.status = options.status;
    this.statusText = options.statusText;
    this.url = options.url;
    this.body = options.body;
  }
}

export function buildQueryString(
  params?: QueryParams,
  arrayFormat: ArrayQueryFormat = "repeat",
): string {
  if (!params) return "";

  const searchParams = new URLSearchParams();

  const append = (key: string, value: QueryParamValue) => {
    if (value === undefined || value === null) return;

    if (Array.isArray(value)) {
      const validItems = value.filter(
        (item): item is Exclude<QueryParamValue, null | undefined> =>
          item !== undefined && item !== null,
      );
      if (validItems.length === 0) return;

      if (
        arrayFormat === "comma" &&
        validItems.every((item) => typeof item !== "object")
      ) {
        searchParams.append(key, validItems.map(String).join(","));
        return;
      }

      validItems.forEach((item, index) => {
        if (typeof item === "object") {
          append(`${key}[${index}]`, item);
        } else if (arrayFormat === "brackets") {
          searchParams.append(`${key}[]`, String(item));
        } else if (arrayFormat === "indices") {
          searchParams.append(`${key}[${index}]`, String(item));
        } else {
          searchParams.append(key, String(item));
        }
      });
      return;
    }

    if (typeof value === "object") {
      Object.entries(value).forEach(([nestedKey, nestedValue]) => {
        append(`${key}[${nestedKey}]`, nestedValue);
      });
      return;
    }

    searchParams.append(key, String(value));
  };

  Object.entries(params).forEach(([key, value]) => append(key, value));

  return searchParams.toString();
}

export interface ServerFetchOptions extends Omit<RequestInit, "next" | "body"> {
  baseUrl?: string;
  params?: QueryParams;
  arrayFormat?: ArrayQueryFormat;
  paramsSerializer?: (params: QueryParams) => string;
  body?: BodyInit | Record<string, unknown> | unknown[] | null;
  revalidate?: number | false;
  tags?: string[];
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

function isPlainBodyObject(
  body: ServerFetchOptions["body"],
): body is Record<string, unknown> | unknown[] {
  if (!body || typeof body !== "object") return false;
  if (
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body) ||
    (typeof ReadableStream !== "undefined" && body instanceof ReadableStream)
  ) {
    return false;
  }
  return true;
}

/**
 * Backend-agnostic native fetch wrapper for Next.js Server Components & Route Handlers.
 * Supports Next.js Data Cache (revalidate, tags), flexible query serialization,
 * request timeout, automatic JSON body encoding, and typed errors.
 */
export async function serverFetch<T>(
  path: string,
  options: ServerFetchOptions = {},
): Promise<T> {
  const {
    baseUrl = env.NEXT_PUBLIC_BASE_URL,
    params,
    arrayFormat = "repeat",
    paramsSerializer,
    body,
    revalidate,
    tags,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers,
    signal,
    ...restOptions
  } = options;

  const isAbsoluteUrl = /^https?:\/\//i.test(path);
  const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const query = params
    ? paramsSerializer
      ? paramsSerializer(params)
      : buildQueryString(params, arrayFormat)
    : "";
  const url = `${isAbsoluteUrl ? path : `${cleanBaseUrl}${cleanPath}`}${query ? `?${query}` : ""}`;

  const nextOptions: NextFetchRequestConfig = {};
  if (revalidate !== undefined) {
    nextOptions.revalidate = revalidate;
  }
  if (tags && tags.length > 0) {
    nextOptions.tags = tags;
  }

  const timeoutSignal =
    timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : undefined;
  const combinedSignal =
    signal && timeoutSignal
      ? AbortSignal.any([signal, timeoutSignal])
      : (signal ?? timeoutSignal);

  const isJsonBody = isPlainBodyObject(body);
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("Accept")) {
    mergedHeaders.set("Accept", "application/json");
  }
  if (isJsonBody && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...restOptions,
    headers: mergedHeaders,
    body: isJsonBody
      ? JSON.stringify(body)
      : (body as BodyInit | null | undefined),
    signal: combinedSignal,
    ...(Object.keys(nextOptions).length > 0 ? { next: nextOptions } : {}),
  });

  if (!response.ok) {
    let errorBody: unknown;
    try {
      const contentType = response.headers.get("content-type") ?? "";
      errorBody = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
    } catch {
      errorBody = undefined;
    }

    throw new ServerFetchError({
      message: `Server fetch failed (${response.status} ${response.statusText}) for ${path}`,
      status: response.status,
      statusText: response.statusText,
      url,
      body: errorBody,
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

export interface ServerClientConfig {
  baseUrl: string;
  headers?: HeadersInit;
  timeoutMs?: number;
  arrayFormat?: ArrayQueryFormat;
  paramsSerializer?: (params: QueryParams) => string;
}

/**
 * Factory to create dedicated server-side HTTP clients for different backends
 * (e.g., Main REST API, CMS, Auth service, Third-party APIs).
 */
export function createServerClient(config: ServerClientConfig) {
  const request = <T>(path: string, options: ServerFetchOptions = {}) => {
    const headers = new Headers(config.headers);
    if (options.headers) {
      new Headers(options.headers).forEach((value, key) => {
        headers.set(key, value);
      });
    }

    return serverFetch<T>(path, {
      baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs,
      arrayFormat: config.arrayFormat,
      paramsSerializer: config.paramsSerializer,
      ...options,
      headers,
    });
  };

  return {
    request,
    get: <T>(
      path: string,
      options?: Omit<ServerFetchOptions, "method" | "body">,
    ) => request<T>(path, { ...options, method: "GET" }),
    post: <T>(
      path: string,
      body?: ServerFetchOptions["body"],
      options?: Omit<ServerFetchOptions, "method" | "body">,
    ) => request<T>(path, { ...options, method: "POST", body }),
    put: <T>(
      path: string,
      body?: ServerFetchOptions["body"],
      options?: Omit<ServerFetchOptions, "method" | "body">,
    ) => request<T>(path, { ...options, method: "PUT", body }),
    patch: <T>(
      path: string,
      body?: ServerFetchOptions["body"],
      options?: Omit<ServerFetchOptions, "method" | "body">,
    ) => request<T>(path, { ...options, method: "PATCH", body }),
    delete: <T>(path: string, options?: Omit<ServerFetchOptions, "method">) =>
      request<T>(path, { ...options, method: "DELETE" }),
  };
}
