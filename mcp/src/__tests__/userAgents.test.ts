import { registerUserAgentTools } from '../tools/userAgents';
import { captureTools, recordingFetch } from './helpers';

describe('user agent tools', () => {
  it('list_user_agentsはページングをクエリへ変換する', async () => {
    const { fetchImpl, calls } = recordingFetch(() =>
      new Response(
        JSON.stringify({
          results: [{ _id: 'ua-1', name: 'Chrome' }],
          total: 1,
          page: 1,
          totalPages: 1,
        }),
        { status: 200 },
      ),
    );
    const tools = captureTools(registerUserAgentTools, fetchImpl);
    const result = await tools['list_user_agents']({ page: 2, limit: 10 });
    expect(calls[0].url).toBe(
      'http://localhost:3000/api/user-agents?page=2&limit=10',
    );
    const parsed = JSON.parse(result.content[0].text);
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].name).toBe('Chrome');
  });
});
