/**
 * LLMが扱いやすい形へのレスポンス整形ユーティリティ。
 */

export interface ListSummary<T> {
  total: number | undefined;
  page: number | undefined;
  totalPages: number | undefined;
  count: number;
  results: T[];
}

const DEFAULT_MAX_FIELD_LENGTH = 2000;

/**
 * 一覧系レスポンスを、ページング情報と共に要約する。
 * 実APIはエンドポイントごとに results(API:/api/yaras,/api/user-agents)と
 * docs+totalDocs(API:/api/webpages,/api/responses,/api/websites,/api/payloads,
 * /api/screenshots)の2系統の形状を返すため、両方に対応する。
 */
export function summarizeList<T extends Record<string, unknown>>(
  payload: unknown,
): ListSummary<T> {
  const record = (payload ?? {}) as Record<string, unknown>;
  const results =
    firstArray(record.results) ??
    firstArray(record.docs) ??
    firstArray(record.webpages) ??
    firstArray(record.data) ??
    [];
  return {
    total: asNumber(record.total ?? record.totalDocs),
    page: asNumber(record.page),
    totalPages: asNumber(record.totalPages),
    count: results.length,
    results: results.map((item) => truncateDeep(item as T)),
  };
}

function firstArray(value: unknown): unknown[] | undefined {
  return Array.isArray(value) ? (value as unknown[]) : undefined;
}

/**
 * website by-url検索用にURLをbase64(utf-8)エンコードする。
 * API側で Buffer.from(param, 'base64') として復号するため。
 */
export function encodeUrlForLookup(url: string): string {
  return Buffer.from(url, 'utf-8').toString('base64');
}

/**
 * オブジェクト内の長大な文字列フィールド(HARやレスポンス本文など)を切り詰める。
 */
export function truncateDeep<T>(value: T, maxLength = DEFAULT_MAX_FIELD_LENGTH): T {
  if (typeof value === 'string') {
    return truncateString(value, maxLength) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => truncateDeep(item, maxLength)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      out[key] = truncateDeep(inner, maxLength);
    }
    return out as unknown as T;
  }
  return value;
}

export function truncateString(value: string, maxLength = DEFAULT_MAX_FIELD_LENGTH): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength)}...[truncated ${value.length - maxLength} chars]`;
}

function asNumber(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
