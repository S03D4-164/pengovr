import { registerHealthTools, createToolContext } from '../tools/health';
import type { FetchLike } from '../lib/api-client';

type ToolHandler = (args: Record<string, never>) => Promise<unknown>;

function buildRegisteredTool(fetchImpl: FetchLike): ToolHandler {
  let handler: ToolHandler | undefined;
  const server = {
    registerTool: (_name: string, _config: unknown, fn: unknown) => {
      handler = fn as ToolHandler;
    },
  };
  const ctx = createToolContext({
    baseUrl: 'http://localhost:3000',
    fetchImpl,
  });
  registerHealthTools(server as never, ctx);
  if (!handler) {
    throw new Error('tool was not registered');
  }
  return handler;
}

describe('check_health tool', () => {
  it('正常時はAPIの応答をok:trueで返す', async () => {
    const calls: { url: string; init?: { method?: string } }[] = [];
    const handler = buildRegisteredTool(async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ status: 'OK' }), { status: 200 });
    });
    const result = (await handler({})) as {
      content: { type: string; text: string }[];
      isError?: boolean;
    };
    expect(calls[0].url).toBe('http://localhost:3000/api/health');
    expect(calls[0].init?.method).toBe('GET');
    expect(result.isError).toBeFalsy();
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.ok).toBe(true);
    expect(parsed.api.status).toBe('OK');
  });

  it('APIが落ちている場合は構造化エラーをisError:trueで返す', async () => {
    const handler = buildRegisteredTool(async () => {
      throw new Error('ECONNREFUSED');
    });
    const result = (await handler({})) as {
      content: { type: string; text: string }[];
      isError?: boolean;
    };
    expect(result.isError).toBe(true);
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.error).toBe('api_unreachable');
  });

  it('HTTP 500の場合はapi_errorとしてステータスを含める', async () => {
    const handler = buildRegisteredTool(
      async () => new Response('boom', { status: 500 }),
    );
    const result = (await handler({})) as {
      content: { type: string; text: string }[];
      isError?: boolean;
    };
    expect(result.isError).toBe(true);
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.error).toBe('api_error');
    expect(parsed.status).toBe(500);
  });
});
