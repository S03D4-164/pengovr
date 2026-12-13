import { isAuthorized, validateStartup } from '../lib/http-auth';
import { loadConfig } from '../config';

describe('http auth helpers', () => {
  it('正しいBearerトークンのみ許可する', () => {
    expect(isAuthorized('Bearer secret', 'secret')).toBe(true);
    expect(isAuthorized('Bearer wrong', 'secret')).toBe(false);
    expect(isAuthorized('secret', 'secret')).toBe(false);
    expect(isAuthorized(undefined, 'secret')).toBe(false);
    expect(isAuthorized('Bearer  ', 'secret')).toBe(false);
  });

  it('トークン未設定のHTTP起動はバリデーションエラーになる', () => {
    expect(validateStartup(loadConfig({ PENGOVR_MCP_PORT: '3100' }))).toContain(
      'PENGOVR_MCP_TOKEN',
    );
    expect(
      validateStartup(loadConfig({ PENGOVR_MCP_TOKEN: 'tok', PENGOVR_MCP_PORT: '3100' })),
    ).toBeUndefined();
  });
});
