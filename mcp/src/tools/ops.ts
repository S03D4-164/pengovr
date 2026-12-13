import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { truncateDeep } from '../lib/format';

/**
 * 運用系ツール(変更系)。削除系(remove、DELETE)は意図的にツール化しない。
 * 更新系は変更前後の値を応答へ含め、エージェントが変化を確認できるようにする。
 */
export function registerOpsTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'create_yara_rule',
    {
      title: 'Create YARA rule',
      description:
        'YARAルールを新規登録します。登録前に list_yara_rules で同名・同条件の既存ルールがないか必ず確認してください。削除ツールは提供されないため、登録内容は慎重に確認してから実行してください。',
      inputSchema: {
        name: z.string().min(1),
        rule: z.string().min(1),
        actions: z.string().optional(),
        valid: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const created = await ctx.api.post('/api/yaras', {
          name: args.name,
          rule: args.rule,
          actions: args.actions,
          valid: args.valid,
        });
        return { content: textContent({ created: true, yaraRule: truncateDeep(created) }) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'update_yara_rule',
    {
      title: 'Update YARA rule',
      description:
        'YARAルールを更新します。応答には更新前(before)と更新後(after)の値を含みます。変更内容を確認してから実行してください。',
      inputSchema: {
        id: z.string().min(1),
        name: z.string().min(1),
        rule: z.string().min(1),
        actions: z.string().optional(),
        valid: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const before = await ctx.api.get(`/api/yaras/${encodeURIComponent(args.id)}`);
        const after = await ctx.api.put(`/api/yaras/${encodeURIComponent(args.id)}`, {
          name: args.name,
          rule: args.rule,
          actions: args.actions,
          valid: args.valid,
        });
        return {
          content: textContent({
            updated: true,
            id: args.id,
            before: truncateDeep(before),
            after: truncateDeep(after),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'create_user_agent',
    {
      title: 'Create user agent profile',
      description:
        'スクレイピング用のUserAgentプロファイルを新規登録します。既存の重複は list_user_agents で確認してください。',
      inputSchema: {
        name: z.string().min(1),
        userAgent: z.string().min(1),
      },
    },
    async (args) => {
      try {
        const created = await ctx.api.post('/api/user-agents', {
          name: args.name,
          userAgent: args.userAgent,
        });
        return { content: textContent({ created: true, userAgent: truncateDeep(created) }) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'update_user_agent',
    {
      title: 'Update user agent profile',
      description:
        'UserAgentプロファイルを更新します。応答には更新前(before)と更新後(after)の値を含みます。',
      inputSchema: {
        id: z.string().min(1),
        name: z.string().min(1),
        userAgent: z.string().min(1),
      },
    },
    async (args) => {
      try {
        const before = await ctx.api.get(`/api/user-agents/${encodeURIComponent(args.id)}`);
        const after = await ctx.api.put(`/api/user-agents/${encodeURIComponent(args.id)}`, {
          name: args.name,
          userAgent: args.userAgent,
        });
        return {
          content: textContent({
            updated: true,
            id: args.id,
            before: truncateDeep(before),
            after: truncateDeep(after),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'set_website_track',
    {
      title: 'Toggle website tracking',
      description:
        'Websiteの継続監視(track)をON/OFFします。応答には変更前後の値を含みます。ONにすると定期トラッキングの対象になります。',
      inputSchema: {
        websiteId: z.string().min(1),
        track: z.boolean(),
      },
    },
    async (args) => {
      try {
        const before = await ctx.api.get(
          `/api/websites/${encodeURIComponent(args.websiteId)}`,
        );
        const after = await ctx.api.patch(
          `/api/websites/${encodeURIComponent(args.websiteId)}`,
          { track: args.track },
        );
        return {
          content: textContent({
            updated: true,
            websiteId: args.websiteId,
            track: args.track,
            before: truncateDeep(before),
            after: truncateDeep(after),
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'set_website_tag',
    {
      title: 'Set tags on a website',
      description:
        'Websiteにタグを設定します。tagsに配列を渡すと完全上書き、空配列[]を渡すとタグをすべてクリアします。各タグはオブジェクト形式({ key: "category", value: "phishing" } 等)で指定してください。応答には更新前後のtag配列を含みます。',
      inputSchema: {
        websiteId: z.string().min(1),
        tags: z.array(z.record(z.unknown())),
      },
    },
    async (args) => {
      try {
        const before = await ctx.api.get<Record<string, unknown>>(
          `/api/websites/${encodeURIComponent(args.websiteId)}`,
        );
        const after = await ctx.api.patch<Record<string, unknown>>(
          `/api/websites/${encodeURIComponent(args.websiteId)}`,
          { tag: args.tags },
        );
        return {
          content: textContent({
            updated: true,
            websiteId: args.websiteId,
            tagsBefore: (before as Record<string, unknown>)?.tag ?? [],
            tagsAfter: (after as Record<string, unknown>)?.tag ?? [],
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
