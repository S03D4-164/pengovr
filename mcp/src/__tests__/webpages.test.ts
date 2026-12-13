import { registerWebpageTools } from '../tools/webpages';
import { captureTools, recordingFetch } from './helpers';

describe('webpage tools', () => {
  it('list_webpagesはフィルタをクエリへ変換し要約を返す', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(
        JSON.stringify({ results: [{ _id: 'webpage-1' }], total: 1, page: 1, totalPages: 1 }),
        { status: 200 },
      ),
    );
    const tools = captureTools(registerWebpageTools, fetchImpl);
    const result = await tools['list_webpages']({
      page: 1,
      limit: 20,
      search: 'example',
      yaraRuleId: 'yara-1',
      startDate: '',
    });
    expect(calls[0].url).toBe(
      'http://localhost:3000/api/webpages?page=1&limit=20&search=example&yaraRuleId=yara-1',
    );
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.total).toBe(1);
    expect(parsed.count).toBe(1);
    expect(parsed.results[0]._id).toBe('webpage-1');
    expect(result.isError).toBeFalsy();
  });

  it('get_webpageはIDをパスに埋め込み長大フィールドを切り詰める', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(
          JSON.stringify({ _id: 'webpage-1', har: 'h'.repeat(9000) }),
          { status: 200 },
        ),
    );
    const tools = captureTools(registerWebpageTools, fetchImpl);
    const result = await tools['get_webpage']({ id: 'webpage-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/webpages/webpage-1');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed._id).toBe('webpage-1');
    expect(parsed.har).toContain('[truncated ');
  });

  it('APIエラー時はisError:trueで構造化エラーを返す', async () => {
    const { fetchImpl } = recordingFetch(() => new Response('none', { status: 500 }));
    const tools = captureTools(registerWebpageTools, fetchImpl);
    const result = await tools['get_webpage']({ id: 'missing' });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).error).toBe('api_error');
  });
});
