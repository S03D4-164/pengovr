import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList, truncateDeep } from '../lib/format';

/**
 * Response(取得済みHTTP応答)の照会ツール群。
 */
export function registerResponseTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_responses',
    {
      title: 'List HTTP responses',
      description:
        'スクレイピングで取得したHTTP応答の一覧を取得します。search、期間、urlRegex/textRegex/ipRegex/yaraRegex、payloadId/yaraRuleId(ヒット絞り込み)を指定できます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        urlRegex: z.string().optional(),
        textRegex: z.string().optional(),
        ipRegex: z.string().optional(),
        yaraRegex: z.string().optional(),
        payloadId: z.string().optional(),
        yaraRuleId: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/responses', {
          page: args.page,
          limit: args.limit,
          search: args.search,
          startDate: args.startDate,
          endDate: args.endDate,
          urlRegex: args.urlRegex,
          textRegex: args.textRegex,
          ipRegex: args.ipRegex,
          yaraRegex: args.yaraRegex,
          payloadId: args.payloadId,
          yaraRuleId: args.yaraRuleId,
        });
        return { content: textContent(summarizeList(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_response',
    {
      title: 'Get HTTP response detail',
      description:
        'ResponseIDで応答1件の詳細(本文、YARAヒット等)を取得します。長い本文は切り詰められます。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/responses/${encodeURIComponent(args.id)}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
