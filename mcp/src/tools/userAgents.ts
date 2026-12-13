import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList } from '../lib/format';

/**
 * UserAgentプロファイルの照会ツール群(スクレイピング時のUA指定の参照用)。
 */
export function registerUserAgentTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_user_agents',
    {
      title: 'List user agent profiles',
      description:
        'スクレイピング時に指定できるUserAgentプロファイルの一覧を取得します。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/user-agents', {
          page: args.page,
          limit: args.limit,
        });
        return { content: textContent(summarizeList(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
