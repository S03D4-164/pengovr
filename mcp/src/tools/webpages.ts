import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList, truncateDeep } from '../lib/format';

/**
 * Webpage(スクレイピング単位)の照会ツール群。
 */
export function registerWebpageTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_webpages',
    {
      title: 'List scraped webpages',
      description:
        'スクレイピング済みWebpageの一覧を取得します。search(URL部分一致)、期間、payloadId/yaraRuleId(ヒット絞り込み)、ページングを指定できます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        payloadId: z.string().optional(),
        yaraRuleId: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/webpages', {
          page: args.page,
          limit: args.limit,
          search: args.search,
          startDate: args.startDate,
          endDate: args.endDate,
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
    'get_webpage',
    {
      title: 'Get webpage detail',
      description:
        'WebpageIDでスクレイピング結果1件の詳細を取得します。list_webpagesの結果に含まれる_idを指定してください。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/webpages/${encodeURIComponent(args.id)}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
