import { loadConfig } from '../config';

describe('loadConfig', () => {
  it('未設定の場合は既定のベースURLへフォールバックする', () => {
    const config = loadConfig({});
    expect(config.apiBaseUrl).toBe('http://localhost:3000');
    expect(config.httpToken).toBeUndefined();
    expect(config.httpPort).toBe(3100);
  });

  it('PENGOVR_API_BASE_URLが設定されている場合はそれを使い、末尾スラッシュを除去する', () => {
    const config = loadConfig({ PENGOVR_API_BASE_URL: 'http://api.example:3000/' });
    expect(config.apiBaseUrl).toBe('http://api.example:3000');
  });

  it('空白のみの環境変数は未設定扱いにする', () => {
    const config = loadConfig({ PENGOVR_API_BASE_URL: '   ' });
    expect(config.apiBaseUrl).toBe('http://localhost:3000');
  });

  it('HTTP関連の環境変数を読み込む', () => {
    const config = loadConfig({
      PENGOVR_MCP_TOKEN: 'secret-token',
      PENGOVR_MCP_PORT: '3200',
    });
    expect(config.httpToken).toBe('secret-token');
    expect(config.httpPort).toBe(3200);
  });
});
