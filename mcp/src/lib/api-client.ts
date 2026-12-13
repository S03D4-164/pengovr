/**
 * pengovr REST API向けの薄いHTTPクライアント。
 * すべてのMCPツールはこのクライアント経由でAPIを呼ぶ。
 * テストでは fetchImpl を差し替えてネットワークをモックする。
 */

export class ApiError extends Error {
  readonly status: number;
  readonly endpoint: string;
  readonly bodyText: string;

  constructor(args: { status: number; endpoint: string; bodyText: string }) {
    super(`API request failed: ${args.status} ${args.endpoint}`);
    this.name = 'ApiError';
    this.status = args.status;
    this.endpoint = args.endpoint;
    this.bodyText = args.bodyText;
  }
}

export class ApiNetworkError extends Error {
  readonly endpoint: string;
  readonly cause?: unknown;

  constructor(args: { endpoint: string; cause?: unknown }) {
    super(`API unreachable: ${args.endpoint}`);
    this.name = 'ApiNetworkError';
    this.endpoint = args.endpoint;
    this.cause = args.cause;
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface RequestOptions {
  query?: QueryParams;
  body?: unknown;
  timeoutMs?: number;
}

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: FetchLike;
  defaultTimeoutMs?: number;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly defaultTimeoutMs: number;

  constructor(options: ApiClientOptions) {
    this.baseUrl = stripTrailingSlash(options.baseUrl);
    // Node 18+ はグローバルfetchを持つ。テストでは差し替え可能にする。
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 15000;
  }

  async get<T>(path: string, query?: QueryParams): Promise<T> {
    return this.request<T>('GET', path, { query });
  }

  async getText(path: string, query?: QueryParams): Promise<string> {
    return this.requestText('GET', path, { query });
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, { body });
  }

  async put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', path, { body });
  }

  async patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, { body });
  }

  private async request<T>(
    method: string,
    path: string,
    options: RequestOptions,
  ): Promise<T> {
    const text = await this.requestText(method, path, options);
    if (text.length === 0) {
      return undefined as unknown as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      // JSONでない場合は生テキストをそのまま返す
      return text as unknown as T;
    }
  }

  private async requestText(
    method: string,
    path: string,
    options: RequestOptions,
  ): Promise<string> {
    const url = buildUrl(this.baseUrl, path, options.query);
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers:
          options.body === undefined
            ? { Accept: 'application/json' }
            : { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (err) {
      throw new ApiNetworkError({ endpoint: url, cause: err });
    } finally {
      clearTimeout(timer);
    }

    const bodyText = await response.text();
    if (!response.ok) {
      throw new ApiError({
        status: response.status,
        endpoint: url,
        bodyText,
      });
    }
    return bodyText;
  }
}

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: QueryParams,
): string {
  const base = stripTrailingSlash(baseUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${base}${normalizedPath}`;
  const qs = buildQueryString(query);
  if (qs.length > 0) {
    url += `?${qs}`;
  }
  return url;
}

export function buildQueryString(query?: QueryParams): string {
  if (!query) {
    return '';
  }
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) {
      continue;
    }
    if (value === '') {
      continue;
    }
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.join('&');
}

function stripTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}
