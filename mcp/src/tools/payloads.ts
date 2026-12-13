import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList, truncateDeep } from '../lib/format';

/**
 * Payload(検出されたペイロード)の照会ツール群。
 */
export function registerPayloadTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_payloads',
    {
      title: 'List detected payloads',
      description:
        'スクレイピングで検出されたペイロードの一覧を取得します。searchとページングを指定できます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/payloads', {
          page: args.page,
          limit: args.limit,
          search: args.search,
        });
        return { content: textContent(summarizeList(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_payload',
    {
      title: 'Get payload detail',
      description:
        'PayloadIDでペイロード1件の詳細(ハッシュ、YARAヒット等)を取得します。長大な内容は切り詰められます。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/payloads/${encodeURIComponent(args.id)}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}

/**
 * VT検索の依頼ツール(payloadsモジュール内に同居)。
 */
export function registerVtSearchTool(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'search_payload_on_virustotal',
    {
      title: 'Queue VirusTotal search for payload',
      description:
        'ペイロードをVirusTotalで検索するタスクを投入します。payloadIdは list_payloads/get_payload で確認した_idを指定してください。結果はペイロード詳細に反映されます。',
      inputSchema: { payloadId: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.post(
          `/api/payloads/${encodeURIComponent(args.payloadId)}/vt-search`,
        );
        return {
          content: textContent({
            queued: true,
            payloadId: args.payloadId,
            api: payload,
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
