import { registerTaskTools } from '../tools/tasks';
import { captureTools, recordingFetch } from './helpers';

describe('scraping task tools', () => {
  it('create_scraping_taskはURLとoptionsをPOST /api/tasksへ送る', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(JSON.stringify({ message: 'Task created successfully', webpageId: 'w-9' }), {
          status: 201,
        }),
    );
    const tools = captureTools(registerTaskTools, fetchImpl);
    const result = await tools['create_scraping_task']({
      url: 'https://suspect.example/',
      options: { noenrich: true },
    });
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].url).toBe('http://localhost:3000/api/tasks');
    // デフォルト値(timeout=60, delay=10)にユーザー指定(noenrich)がマージされること
    const body = JSON.parse(calls[0].init?.body ?? '{}');
    expect(body.options.timeout).toBe(60);
    expect(body.options.delay).toBe(10);
    expect(body.options.noenrich).toBe(true);
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.submitted).toBe(true);
    expect(parsed.webpageId).toBe('w-9');
  });

  it('optionsを省略した場合もデフォルト値が補われること', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ webpageId: 'w-10' }), { status: 201 }),
    );
    const tools = captureTools(registerTaskTools, fetchImpl);
    await tools['create_scraping_task']({ url: 'https://no-opts.example/' });
    const body = JSON.parse(calls[0].init?.body ?? '{}');
    expect(body.options.timeout).toBe(60);
    expect(body.options.delay).toBe(10);
  });

  it('ユーザー指定のtimeout/delayはデフォルト値より優先されること', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ webpageId: 'w-11' }), { status: 201 }),
    );
    const tools = captureTools(registerTaskTools, fetchImpl);
    await tools['create_scraping_task']({
      url: 'https://custom-opts.example/',
      options: { timeout: 120, delay: 0 },
    });
    const body = JSON.parse(calls[0].init?.body ?? '{}');
    expect(body.options.timeout).toBe(120);
    expect(body.options.delay).toBe(0);
  });

  it('無効URLは投入せずinvalid_urlエラーを返す', async () => {
    const { fetchImpl, calls } = recordingFetch(() => new Response('{}', { status: 200 }));
    const tools = captureTools(registerTaskTools, fetchImpl);
    const result = await tools['create_scraping_task']({ url: 'notaurl' });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).error).toBe('invalid_url');
    expect(calls).toHaveLength(0);
  });

  it('create_scraping_tasksは成功と失敗を集約し、失敗があっても残りを投入する', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.init?.body?.includes('dup')) {
        return new Response('{"error":"duplicate"}', { status: 409 });
      }
      return new Response(JSON.stringify({ webpageId: `w-${calls.length}` }), { status: 201 });
    });
    const tools = captureTools(registerTaskTools, fetchImpl);
    const result = await tools['create_scraping_tasks']({
      urls: ['https://a.example/', 'notaurl', 'https://dup.example/'],
    });
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.submitted).toBe(1);
    expect(parsed.failed).toBe(2);
    expect(parsed.results).toHaveLength(3);
    expect(parsed.results[1].error).toBe('invalid_url');
    expect(parsed.results[2].error.error).toBe('api_error');
    expect(calls.length).toBe(2);
  });
});
