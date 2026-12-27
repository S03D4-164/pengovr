import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolContext } from './health';
import { textContent, errorContent, describeApiError } from './health';

const URL_PATTERN = /^(http|ftp)s?:\/\/.+/;

function validateUrl(url: string): string | undefined {
  if (!URL_PATTERN.test(url)) {
    return 'URL must match ^(http|ftp)s?://.+';
  }
  return undefined;
}

/**
 * UIのデフォルト値(ui/src/config/scrapingOptions.ts)に合わせた
 * MCPからの投入時のデフォルトオプション。
 * option未指定時にworker側でNaNが発生するのを防ぐ。
 */
const DEFAULT_SCRAPING_OPTIONS = {
  timeout: 60,  // 秒
  delay: 10,    // 秒
  language: 'ja',
  maxNetworkCaptures: 100,
};

/**
 * ユーザー指定のoptionsとデフォルト値をマージする。
 * ユーザー指定が優先される。
 */
function mergeOptions(userOptions?: Record<string, unknown>): Record<string, unknown> {
  return { ...DEFAULT_SCRAPING_OPTIONS, ...userOptions };
}

interface CreateTaskResult {
  message?: string;
  webpageId?: string;
}
export function registerTaskTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    'create_scraping_task',
    {
      title: 'Submit URL for scraping',
      description:
        'URLを指定してスクレイピングタスクを投入します。即時にwebpageIdを返します(結果は list_webpages/get_webpage で後から照会)。optionsにはAPI準拠のオプション(noenrich等)をそのまま渡せます。',
      inputSchema: {
        url: z.string().min(1),
        options: z.record(z.unknown()).optional(),
      },
    },
    async (args) => {
      const invalid = validateUrl(args.url);
      if (invalid) {
        return {
          content: errorContent({ error: 'invalid_url', url: args.url, details: invalid }),
          isError: true,
        };
      }
      try {
        const result = await ctx.api.post<CreateTaskResult>('/api/tasks', {
          url: args.url,
          options: mergeOptions(args.options),
        });
        return {
          content: textContent({
            submitted: true,
            url: args.url,
            webpageId: result?.webpageId,
            message: result?.message,
            note: '結果は get_webpage / list_webpages で照会してください。',
          }),
        };
      } catch (err) {
        return { content: errorContent(describeApiError(err)), isError: true };
      }
    },
  );

  server.registerTool(
    'create_scraping_tasks',
    {
      title: 'Submit multiple URLs for scraping',
      description:
        'URLの配列を一括でスクレイピングタスクとして投入します。各URLごとの成否とwebpageIdの一覧を返します(1件失敗しても残りは投入されます)。',
      inputSchema: {
        urls: z.array(z.string().min(1)).min(1),
        options: z.record(z.unknown()).optional(),
      },
    },
    async (args) => {
      const results: Record<string, unknown>[] = [];
      let created = 0;
      let failed = 0;
      for (const url of args.urls) {
        const invalid = validateUrl(url);
        if (invalid) {
          failed += 1;
          results.push({ url, ok: false, error: 'invalid_url', details: invalid });
          continue;
        }
        try {
          const result = await ctx.api.post<CreateTaskResult>('/api/tasks', {
            url,
            options: mergeOptions(args.options),
          });
          created += 1;
          results.push({ url, ok: true, webpageId: result?.webpageId });
        } catch (err) {
          failed += 1;
          results.push({ url, ok: false, error: describeApiError(err) });
        }
      }
      return {
        content: textContent({
          submitted: created,
          failed,
          results,
          note: '結果は get_webpage / list_webpages で照会してください。',
        }),
      };
    },
  );
}
