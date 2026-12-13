import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { encodeUrlForLookup, summarizeList, truncateDeep } from '../lib/format';

/**
 * Website(調査対象サイト)の照会ツール群。
 */
export function registerWebsiteTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_websites',
    {
      title: 'List tracked websites',
      description:
        'Website(調査対象サイト)の一覧を取得します。onlyTracking=trueで継続監視中のサイトのみに絞り込めます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        onlyTracking: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/websites', {
          page: args.page,
          limit: args.limit,
          search: args.search,
          startDate: args.startDate,
          endDate: args.endDate,
          onlyTracking: args.onlyTracking === undefined ? undefined : String(args.onlyTracking),
        });
        return { content: textContent(summarizeList(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_website',
    {
      title: 'Get website detail',
      description:
        'WebsiteIDでサイト1件の詳細(GSB判定や監視設定を含む)を取得します。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/websites/${encodeURIComponent(args.id)}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'find_website_by_url',
    {
      title: 'Find website by URL',
      description:
        'URLでWebsiteを検索します。URLはそのまま渡してください(内部でAPIが要求するbase64形式に変換します)。',
      inputSchema: { url: z.string().min(1) },
    },
    async (args) => {
      try {
        const encoded = encodeURIComponent(encodeUrlForLookup(args.url));
        const payload = await ctx.api.get(`/api/websites/by-url/${encoded}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}

/**
 * GSBルックアップの依頼ツール(websitesモジュール内に同居)。
 */
export function registerGsbLookupTool(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'trigger_gsb_lookup',
    {
      title: 'Queue Google Safe Browsing lookup',
      description:
        'Websiteに対してGSBルックアップを投入します。versionに v4 または v5 を指定してください(APIの gsb-lookup / gsb-lookup-v5 に対応)。websiteIdは list_websites/find_website_by_url で確認した_idを指定してください。',
      inputSchema: {
        websiteId: z.string().min(1),
        version: z.enum(['v4', 'v5']).default('v4'),
      },
    },
    async (args) => {
      try {
        const suffix = args.version === 'v5' ? 'gsb-lookup-v5' : 'gsb-lookup';
        const payload = await ctx.api.post(
          `/api/websites/${encodeURIComponent(args.websiteId)}/${suffix}`,
        );
        return {
          content: textContent({
            queued: true,
            websiteId: args.websiteId,
            version: args.version,
            api: payload,
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
