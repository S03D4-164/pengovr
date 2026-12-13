import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';
import { truncateDeep } from '../lib/format';

interface AiQueueResult {
  message?: string;
  taskId?: string;
}

/**
 * AI解説(Gemini/Bedrock)の依頼と結果取得ツール群。
 */
export function registerAiTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'explain_with_ai',
    {
      title: 'Request AI explanation',
      description:
        'AI(GeminiまたはBedrock)による解説を依頼します。webpageId/targetIdを指定した場合はその対象の解説(/api/ai/explain)、contentのみを渡した場合は生テキストの解説(/api/ai/explain-content)を行います。taskIdを返すので get_ai_explanation_result で結果を取得してください。',
      inputSchema: {
        content: z.string().min(1),
        ai: z.enum(['gemini', 'bedrock']).default('gemini'),
        webpageId: z.string().optional(),
        targetId: z.string().optional(),
        targetType: z.string().optional(),
      },
    },
    async (args) => {
      try {
        const hasTarget = Boolean(args.webpageId || args.targetId);
        const result = hasTarget
          ? await ctx.api.post<AiQueueResult>('/api/ai/explain', {
              content: args.content,
              ai: args.ai,
              webpageId: args.webpageId,
              targetId: args.targetId,
              targetType: args.targetType,
            })
          : await ctx.api.post<AiQueueResult>('/api/ai/explain-content', {
              content: args.content,
              ai: args.ai,
            });
        return {
          content: textContent({
            queued: true,
            taskId: result?.taskId,
            message: result?.message,
            note: 'get_ai_explanation_result で結果を取得してください。',
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'get_ai_explanation_result',
    {
      title: 'Get AI explanation result',
      description:
        'explain_with_ai が返したtaskIdで、AI解説の結果(または処理中ステータス)を取得します。',
      inputSchema: { taskId: z.string().min(1) },
    },
    async (args) => {
      try {
        const payload = await ctx.api.get(
          `/api/ai/result/${encodeURIComponent(args.taskId)}`,
        );
        return { content: textContent(truncateDeep(payload)) };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );
}
