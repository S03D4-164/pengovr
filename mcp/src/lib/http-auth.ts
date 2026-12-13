/**
 * HTTPトランスポート用の認証・起動検証ヘルパ(テストから直接importできるよう分離)。
 */
import type { McpConfig } from '../config';

export function isAuthorized(authHeader: string | undefined, token: string): boolean {
  if (!authHeader) {
    return false;
  }
  const match = /^Bearer (.+)$/.exec(authHeader.trim());
  if (!match) {
    return false;
  }
  return match[1] === token;
}

export function validateStartup(config: McpConfig): string | undefined {
  if (!config.httpToken) {
    return 'PENGOVR_MCP_TOKEN is required for the HTTP transport';
  }
  return undefined;
}
