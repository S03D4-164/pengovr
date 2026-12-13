import type { FetchLike } from '../lib/api-client';
import { ApiClient } from '../lib/api-client';

export type ToolHandler = (
  args: Record<string, unknown>,
) => Promise<{
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}>;

/* eslint-disable @typescript-eslint/no-explicit-any */
type ToolRegistrar = (server: any, ctx: any) => void;

/**
 * registerXxxTools(server, ctx) で登録されるツールのハンドラを取り出すための
 * テスト用フェイクMcpServer。
 */
export function captureTools(
  register: ToolRegistrar,
  fetchImpl: FetchLike,
): Record<string, ToolHandler> {
  const handlers: Record<string, ToolHandler> = {};
  const server = {
    registerTool: (name: string, _config: unknown, fn: unknown) => {
      handlers[name] = fn as ToolHandler;
    },
  };
  const ctx = { api: new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl }) };
  register(server, ctx);
  return handlers;
}

export type RecordedCall = { url: string; init?: { method?: string; body?: string } };

export function recordingFetch(
  responder: (call: RecordedCall) => Response | Promise<Response>,
): { fetchImpl: FetchLike; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    return responder(call);
  };
  return { fetchImpl, calls };
}
