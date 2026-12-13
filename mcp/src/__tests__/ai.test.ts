import { registerAiTools } from '../tools/ai';
import { captureTools, recordingFetch } from './helpers';

describe('ai tools', () => {
  it('target系引数がある場合は /api/ai/explain を使う', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ taskId: 'ai-1' }), { status: 202 }),
    );
    const tools = captureTools(registerAiTools, fetchImpl);
    const result = await tools['explain_with_ai']({
      content: 'page body text',
      ai: 'bedrock',
      webpageId: 'webpage-1',
      targetType: 'webpage',
    });
    expect(calls[0].url).toBe('http://localhost:3000/api/ai/explain');
    expect(calls[0].init?.body).toContain('"webpageId":"webpage-1"');
    expect(calls[0].init?.body).toContain('"ai":"bedrock"');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.queued).toBe(true);
    expect(parsed.taskId).toBe('ai-1');
  });

  it('contentのみの場合は /api/ai/explain-content を使う', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () => new Response(JSON.stringify({ taskId: 'ai-2' }), { status: 202 }),
    );
    const tools = captureTools(registerAiTools, fetchImpl);
    await tools['explain_with_ai']({ content: 'raw text' });
    expect(calls[0].url).toBe('http://localhost:3000/api/ai/explain-content');
  });

  it('get_ai_explanation_resultはtaskIdで結果を取得する', async () => {
    const { fetchImpl, calls } = recordingFetch(
      () =>
        new Response(
          JSON.stringify({ status: 'done', explanation: 'It is a phishing kit.' }),
          { status: 200 },
        ),
    );
    const tools = captureTools(registerAiTools, fetchImpl);
    const result = await tools['get_ai_explanation_result']({ taskId: 'ai-1' });
    expect(calls[0].url).toBe('http://localhost:3000/api/ai/result/ai-1');
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.status).toBe('done');
    expect(parsed.explanation).toContain('phishing');
  });
});
