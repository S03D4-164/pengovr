import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { truncateDeep, truncateString } from '../lib/format';

const URL_RULE = /^(http|ftp)s?:\/\/.+/;
const DEFAULT_TIMEOUT_SECONDS = 180;
const INITIAL_POLL_DELAY_MS = 1000;
const MAX_POLL_DELAY_MS = 10000;

export interface SleepFn {
  (ms: number): Promise<void>;
}

export const defaultSleep: SleepFn = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

interface CreateTaskResult {
  webpageId?: string;
}

const DEFAULT_SCRAPING_OPTIONS = {
  timeout: 60,  // 秒
  delay: 10,    // 秒
  language: 'ja',
  maxNetworkCaptures: 100,
};

function mergeOptions(userOptions?: Record<string, unknown>): Record<string, unknown> {
  return { ...DEFAULT_SCRAPING_OPTIONS, ...userOptions };
}

interface WebpageDetail {
  status?: string;
  websiteId?: unknown;
  [key: string]: unknown;
}

interface RequestsResponsesPayload {
  requests?: unknown[];
  responses?: unknown[];
}

/**
 * scrape_and_wait の中核ロジック(テストでsleepを差し替え可能な形で分離)。
 */
export async function runScrapeAndWait(
  ctx: ToolContext,
  args: { url: string; options?: Record<string, unknown>; timeoutSeconds?: number },
  sleep: SleepFn = defaultSleep,
): Promise<Record<string, unknown>> {
  const deadline = Date.now() + (args.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS) * 1000;
  let delay = INITIAL_POLL_DELAY_MS;

  const created = await ctx.api.post<CreateTaskResult>('/api/tasks', {
    url: args.url,
    options: mergeOptions(args.options),
  });
  const webpageId = created?.webpageId;
  if (!webpageId) {
    throw new Error('API did not return webpageId');
  }

  let webpage: WebpageDetail | undefined;
  while (Date.now() < deadline) {
    await sleep(delay);
    delay = Math.min(delay * 2, MAX_POLL_DELAY_MS);
    webpage = await ctx.api.get<WebpageDetail>(
      `/api/webpages/${encodeURIComponent(webpageId)}`,
    );
    if (isComplete(webpage)) {
      return await summarizeScrapeResult(ctx, {
        url: args.url,
        webpageId,
        webpage,
      });
    }
  }

  return {
    status: 'in_progress',
    url: args.url,
    webpageId,
    note: 'タイムアウトしました。get_webpage / get_webpage_requests_responses で後追いできます。',
  };
}

function isComplete(webpage: WebpageDetail | undefined): boolean {
  if (!webpage) {
    return false;
  }
  // 実APIのWebpageは完了時にHTTPステータス(status: 200 等)を設定する。
  // 文字列表現の完了フラグを持たないため、以下のいずれかを完了とみなす。
  const status = webpage.status;
  if (status !== undefined && status !== null && String(status) !== '') {
    const normalized = String(status).toLowerCase();
    if (['pending', 'running', 'in_progress', 'queued', 'processing'].includes(normalized)) {
      return false;
    }
    return true;
  }
  const requests = (webpage as { requests?: unknown }).requests;
  if (Array.isArray(requests) && requests.length > 0) {
    return true;
  }
  const responses = (webpage as { responses?: unknown }).responses;
  if (Array.isArray(responses) && responses.length > 0) {
    return true;
  }
  const legacy = String(status ?? '').toLowerCase();
  return ['completed', 'complete', 'done', 'finished', 'success'].includes(legacy);
}

async function summarizeScrapeResult(
  ctx: ToolContext,
  args: { url: string; webpageId: string; webpage: WebpageDetail | undefined },
): Promise<Record<string, unknown>> {
  const summary: Record<string, unknown> = {
    status: 'completed',
    url: args.url,
    webpageId: args.webpageId,
    webpage: truncateDeep(args.webpage),
  };

  try {
    const rr = await ctx.api.get<RequestsResponsesPayload>(
      `/api/webpages/${encodeURIComponent(args.webpageId)}/requests-responses`,
    );
    const requests = Array.isArray(rr?.requests) ? rr.requests : [];
    const responses = Array.isArray(rr?.responses) ? rr.responses : [];
    const yaraHits = responses.filter((response) =>
      hasYaraMatch(response as Record<string, unknown>),
    );
    summary.requestsCount = requests.length;
    summary.responsesCount = responses.length;
    summary.yaraHitCount = yaraHits.length;
    summary.yaraHits = truncateDeep(yaraHits);
    summary.sampleResponses = truncateDeep(responses.slice(0, 5));
  } catch (err) {
    summary.requestsResponses = describeApiError(err);
  }

  return summary;
}

function hasYaraMatch(item: Record<string, unknown> | null): boolean {
  if (!item) {
    return false;
  }
  const yara = item.yara ?? item.yaras ?? item.yaraHits ?? item.yaraMatches;
  if (Array.isArray(yara)) {
    return yara.length > 0;
  }
  return Boolean(yara);
}

/**
 * 待機型複合ツールとWebpage成果物(HAR/requests-responses)の照会ツール。
 */
export function registerScrapeWaitTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'get_webpage_requests_responses',
    {
      title: 'Get webpage requests and responses',
      description:
        'WebpageIDで、そのスクレイピングのHTTPリクエスト/レスポンス一覧を取得します。長大な本文は切り詰められます。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get<RequestsResponsesPayload>(
          `/api/webpages/${encodeURIComponent(args.id)}/requests-responses`,
        );
        const requests = Array.isArray(payload?.requests) ? payload.requests : [];
        const responses = Array.isArray(payload?.responses) ? payload.responses : [];
        return {
          content: textContent({
            requestsCount: requests.length,
            responsesCount: responses.length,
            requests: truncateDeep(requests),
            responses: truncateDeep(responses),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_webpage_harfile',
    {
      title: 'Download webpage HAR file',
      description:
        'WebpageIDでHARファイル(HTTP通信ログ全体)を取得します。長大なため既定で切り詰めを適用します。',
      inputSchema: {
        id: z.string().min(1),
        maxChars: z.number().int().min(200).max(200000).optional(),
      },
    },
    async (args) => {
      try {
        const harText = await ctx.api.getText(
          `/api/webpages/${encodeURIComponent(args.id)}/harfile`,
        );
        return {
          content: textContent({
            webpageId: args.id,
            harLength: harText.length,
            truncated: harText.length > (args.maxChars ?? 8000),
            har: truncateString(harText, args.maxChars ?? 8000),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'scrape_and_wait',
    {
      title: 'Submit URL and wait for scraping result',
      description:
        'URLを投入し、スクレイピング完了まで待機して結果サマリ(リクエスト/レスポンス件数、YARAヒット)を返します。timeoutSeconds(既定180)を超えた場合は継続中ステータスとwebpageIdを返します。',
      inputSchema: {
        url: z.string().min(1),
        options: z.record(z.unknown()).optional(),
        timeoutSeconds: z.number().int().min(1).max(1800).optional(),
      },
    },
    async (args) => {
      if (!URL_RULE.test(args.url)) {
        return {
          content: errorContent({
            error: 'invalid_url',
            url: args.url,
            details: 'URL must match ^(http|ftp)s?://.+',
          }),
          isError: true,
        };
      }
      try {
        const payload = await runScrapeAndWait(ctx, args);
        return { content: textContent(payload) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
