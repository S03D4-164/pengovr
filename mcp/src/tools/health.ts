import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiClient, ApiError, ApiNetworkError } from '../lib/api-client';
import type { ApiClientOptions } from '../lib/api-client';

export interface ToolContext {
  api: ApiClient;
}

/**
 * ツールの戻り値として使う共通のコンテンツ生成ヘルパー。
 */
export function textContent(payload: unknown): { type: 'text'; text: string }[] {
  return [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }];
}

export function errorContent(payload: unknown): { type: 'text'; text: string }[] {
  return textContent(payload);
}

export function describeApiError(err: unknown): Record<string, unknown> {
  if (err instanceof ApiError) {
    return {
      error: 'api_error',
      status: err.status,
      endpoint: err.endpoint,
      details: err.bodyText.slice(0, 2000),
    };
  }
  if (err instanceof ApiNetworkError) {
    return { error: 'api_unreachable', endpoint: err.endpoint };
  }
  return { error: 'unexpected_error', message: err instanceof Error ? err.message : String(err) };
}

export function createToolContext(options: ApiClientOptions): ToolContext {
  return { api: new ApiClient(options) };
}

/**
 * check_health: GET /api/health
 * pengovr APIの生存確認を行う。
 */
export function registerHealthTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'check_health',
    {
      title: 'Check pengovr API health',
      description:
        'pengovr REST API(/api/health)の生存確認を行います。ツール動作の最初の確認にも使います。',
      inputSchema: {},
    },
    async () => {
      try {
        const result = await ctx.api.get<{ status?: string; timestamp?: string }>(
          '/api/health',
        );
        return { content: textContent({ ok: true, api: result }) };
      } catch (err) {
        return {
          content: errorContent(describeApiError(err)),
          isError: true,
        };
      }
    },
  );
}
