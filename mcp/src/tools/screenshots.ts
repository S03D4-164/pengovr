import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList, truncateDeep } from '../lib/format';

/**
 * Screenshot(取得済みスクリーンショット)の照会ツール群。
 */
export interface ScreenshotToolContext extends ToolContext {
  apiBaseUrl: string;
}

export function registerScreenshotTools(
  server: McpServer,
  ctx: ScreenshotToolContext,
): void {
  const apiBaseUrl = ctx.apiBaseUrl;

  server.registerTool(
    'list_screenshots',
    {
      title: 'List screenshots',
      description:
        'スクレイピングで取得したスクリーンショットの一覧を取得します。search・期間・ページングを指定できます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/screenshots', {
          page: args.page,
          limit: args.limit,
          search: args.search,
          startDate: args.startDate,
          endDate: args.endDate,
        });
        return { content: textContent(summarizeList(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_screenshot',
    {
      title: 'Get screenshot detail',
      description:
        'ScreenshotIDで1件の詳細を取得します。画像本体は imageUrl のURLから取得できます。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/screenshots/${encodeURIComponent(args.id)}`);
        return {
          content: textContent({
            imageUrl: `${apiBaseUrl}/api/screenshots/${encodeURIComponent(args.id)}`,
            screenshot: truncateDeep(payload),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
