import { registerScreenshotTools } from '../tools/screenshots';
import { captureTools, recordingFetch } from './helpers';
import type { FetchLike } from '../lib/api-client';

function captureScreenshotTools(fetchImpl: FetchLike) {
  return captureTools(
    (server, ctx) =>
      registerScreenshotTools(server, { ...ctx, apiBaseUrl: 'http://localhost:3000' }),
    fetchImpl,
  );
}

describe('screenshot tools', () => {
  it('list_screenshotsは検索条件をクエリへ変換する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(JSON.stringify({ results: [], total: 0 }), { status: 200 }),
    );
    const tools = captureScreenshotTools(fetchImpl);
    await tools['list_screenshots']({ search: 'bank', limit: 5 });
    expect(calls[0].url).toBe(
      'http://localhost:3000/api/screenshots?limit=5&search=bank',
    );
  });

  it('get_screenshotはimageUrlを生成して返す', async () => {
    const { fetchImpl } = recordingFetch(
      () => new Response(JSON.stringify({ _id: 'screenshot-1' }), { status: 200 }),
    );
    const tools = captureScreenshotTools(fetchImpl);
    const result = await tools['get_screenshot']({ id: 'screenshot-1' });
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.imageUrl).toBe(
      'http://localhost:3000/api/screenshots/screenshot-1',
    );
    expect(parsed.screenshot._id).toBe('screenshot-1');
  });
});
