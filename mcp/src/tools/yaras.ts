import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { summarizeList, truncateDeep } from '../lib/format';

/**
 * YARAルールの照会ツール群(変更系は運用系ツールとして別途登録)。
 */
export function registerYaraReadTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'list_yara_rules',
    {
      title: 'List YARA rules',
      description:
        '登録済みYARAルールの一覧を取得します。searchとページングを指定できます。新規ルール登録前に重複確認へも使えます。',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        search: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get('/api/yaras', {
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
    'get_yara_rule',
    {
      title: 'Get YARA rule detail',
      description: 'YARAルールIDで1件の詳細(ルール本文、有効状態)を取得します。',
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(`/api/yaras/${encodeURIComponent(args.id)}`);
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_yara_rules_json',
    {
      title: 'Get synchronized YARA rules JSON',
      description:
        'S3へ同期済みのYARAルールJSON(woker/enricherが使う実効ルールセット)を取得します。',
      inputSchema: {},
    },
    async () => {
      try {
        const payload = await ctx.api.get('/api/yaras/json');
        return { content: textContent(truncateDeep(payload, 4000)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
