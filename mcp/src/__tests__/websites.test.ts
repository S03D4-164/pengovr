import { registerWebsiteTools } from '../tools/websites';
import { captureTools, recordingFetch } from './helpers';

describe('website tools', () => {
  it('list_websitesはonlyTrackingを文字列クエリへ変換する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(JSON.stringify({ results: [], total: 0 }), { status: 200 }),
    );
    const tools = captureTools(registerWebsiteTools, fetchImpl);
    await tools['list_websites']({ onlyTracking: true, limit: 5 });
    expect(calls[0].url).toBe(
      'http://localhost:3000/api/websites?limit=5&onlyTracking=true',
    );
  });

  it('find_website_by_urlはURLをbase64+パーセントエンコードしてby-urlへ投げる', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ _id: 'website-1', url: 'https://例え.jp/' }), { status: 200 }),
    );
    const tools = captureTools(registerWebsiteTools, fetchImpl);
    const result = await tools['find_website_by_url']({ url: 'https://例え.jp/' });
    const expected = encodeURIComponent(
      Buffer.from('https://例え.jp/', 'utf-8').toString('base64'),
    );
    expect(calls[0].url).toBe(
      `http://localhost:3000/api/websites/by-url/${expected}`,
    );
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed._id).toBe('website-1');
  });

  it('get_websiteはIDをパスへ埋め込む', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(JSON.stringify({ _id: 'website-1', track: true }), { status: 200 }),
    );
    const tools = captureTools(registerWebsiteTools, fetchImpl);
    await tools['get_website']({ id: 'website-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/websites/website-1');
  });
});
