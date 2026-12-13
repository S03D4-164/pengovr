/**
 * MCPサーバー全体の設定(環境変数から読み込み)。
 * PENGOVR_API_BASE_URL: 対象pengovr REST APIのベースURL(既定 http://localhost:3000)
 * PENGOVR_MCP_TOKEN:     HTTPトランスポート用のBearerトークン(stdioでは未使用)
 * PENGOVR_MCP_PORT:     HTTPトランスポートの待受ポート(既定 3100)
 */
export interface McpConfig {
  apiBaseUrl: string;
  httpToken?: string;
  httpPort: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  const raw = (env.PENGOVR_API_BASE_URL ?? '').trim();
  const apiBaseUrl = raw.length > 0 ? stripTrailingSlash(raw) : 'http://localhost:3000';
  const tokenRaw = (env.PENGOVR_MCP_TOKEN ?? '').trim();
  const portRaw = parseInt(env.PENGOVR_MCP_PORT ?? '', 10);
  return {
    apiBaseUrl,
    httpToken: tokenRaw.length > 0 ? tokenRaw : undefined,
    httpPort: Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 3100,
  };
}

function stripTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}
