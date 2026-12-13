import {
  ApiClient,
  ApiError,
  ApiNetworkError,
  buildQueryString,
  buildUrl,
  type FetchLike,
} from '../lib/api-client';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildQueryString', () => {
  it('空文字列とundefinedを除外する', () => {
    const qs = buildQueryString({
      page: 1,
      limit: 10,
      search: '',
      startDate: undefined,
      onlyTracking: false,
    });
    expect(qs).toBe('page=1&limit=10&onlyTracking=false');
  });

  it('未指定の場合は空文字列を返す', () => {
    expect(buildQueryString(undefined)).toBe('');
  });
});

describe('buildUrl', () => {
  it('ベースURLとパスを結合しクエリを付ける', () => {
    expect(buildUrl('http://localhost:3000/', '/api/webpages', { page: 2 })).toBe(
      'http://localhost:3000/api/webpages?page=2',
    );
  });
});

describe('ApiClient', () => {
  it('GETでクエリ付きURLを要求しJSONをパースする', async () => {
    let capturedUrl = '';
    let capturedInit: unknown;
    const fetchImpl: FetchLike = async (input, init) => {
      capturedUrl = input;
      capturedInit = init;
      return jsonResponse(200, { results: [], total: 0 });
    };
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    const result = await client.get('/api/webpages', { page: 1, limit: 5 });
    expect(capturedUrl).toBe('http://localhost:3000/api/webpages?page=1&limit=5');
    expect((capturedInit as { method?: string }).method).toBe('GET');
    expect(result).toEqual({ results: [], total: 0 });
  });

  it('POSTでJSONボディを送る', async () => {
    let capturedInit: RequestInit | undefined;
    const fetchImpl: FetchLike = async (_input, init) => {
      capturedInit = init as RequestInit;
      return jsonResponse(201, { message: 'Task created', webpageId: 'abc' });
    };
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    const result = await client.post('/api/tasks', {
      url: 'https://example.com/',
      options: { noenrich: true },
    });
    expect((capturedInit as { method?: string }).method).toBe('POST');
    expect((capturedInit as { body?: string }).body).toBe(
      JSON.stringify({ url: 'https://example.com/', options: { noenrich: true } }),
    );
    expect(result).toEqual({ message: 'Task created', webpageId: 'abc' });
  });

  it('4xx/5xxはApiErrorとしてステータスと本文を保持する', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response('{"error":"Invalid URL"}', { status: 400 });
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    await expect(client.post('/api/tasks', { url: 'bad' })).rejects.toBeInstanceOf(ApiError);
    try {
      await client.post('/api/tasks', { url: 'bad' });
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiError = err as ApiError;
      expect(apiError.status).toBe(400);
      expect(apiError.bodyText).toContain('Invalid URL');
      expect(apiError.endpoint).toContain('/api/tasks');
    }
  });

  it('ネットワーク障害はApiNetworkErrorに変換する', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error('ECONNREFUSED');
    };
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    await expect(client.get('/api/health')).rejects.toBeInstanceOf(ApiNetworkError);
  });

  it('PATCH/PUTも対応メソッドで送る', async () => {
    const methods: string[] = [];
    const fetchImpl: FetchLike = async (_input, init) => {
      methods.push(init?.method ?? '');
      return jsonResponse(200, { ok: true });
    };
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    await client.put('/api/yaras/1', { name: 'r' });
    await client.patch('/api/websites/1', { track: true });
    expect(methods).toEqual(['PUT', 'PATCH']);
  });

  it('空レスポンスはundefinedを返す', async () => {
    const fetchImpl: FetchLike = async () => new Response(null, { status: 204 });
    const client = new ApiClient({ baseUrl: 'http://localhost:3000', fetchImpl });
    await expect(client.get('/api/nothing')).resolves.toBeUndefined();
  });
});
