import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Desearch } from 'desearch-js';
import {
  aiSearch,
  desearchTools,
  search,
  webCrawl,
  webLinksSearch,
  webSearch,
  xLinksSearch,
  xSearch,
} from '../src/index';

const ctx = { toolCallId: 't1', messages: [], context: {} };

function fakeClient() {
  return {
    search: vi.fn(async () => ({ results: [{ title: 'Example', url: 'https://example.org' }] })),
    aiSearch: vi.fn(async () => ({ text: 'summary' })),
    webSearch: vi.fn(async () => ({ data: [{ title: 'a', link: 'https://a', snippet: 's' }] })),
    aiWebLinksSearch: vi.fn(async () => ({ search_results: [] })),
    xSearch: vi.fn(async () => [{ id: '1', text: 'post' }]),
    aiXLinksSearch: vi.fn(async () => ({ miner_tweets: [] })),
    extract: vi.fn(async () => 'page text'),
  };
}

const parse = (t: { inputSchema: unknown }, input: unknown) =>
  (t.inputSchema as { parse: (v: unknown) => unknown }).parse(input);

describe('tool factories', () => {
  it('desearchTools defaults to Search API and non-legacy tools', () => {
    const tools = desearchTools({ apiKey: 'test' });
    expectTypeOf<keyof typeof tools>().toEqualTypeOf<'search' | 'webSearch' | 'xSearch' | 'webCrawl'>();
    expect(Object.keys(tools).sort()).toEqual(['search', 'webCrawl', 'webSearch', 'xSearch']);
    for (const t of Object.values(tools)) {
      expect(t.title).toBeTruthy();
      expect(t.metadata?.readOnlyHint).toBe(true);
      expect(typeof t.description).toBe('string');
      expect(typeof t.execute).toBe('function');
    }
  });

  it('desearchTools respects include', () => {
    const tools = desearchTools({ apiKey: 'test', include: ['webSearch', 'xSearch'] });
    expect(Object.keys(tools)).toEqual(['webSearch', 'xSearch']);
  });

  it('keeps legacy tools available by explicit selection alongside search', async () => {
    const c = fakeClient();
    const tools = desearchTools({
      client: c as unknown as Desearch,
      include: ['search', 'aiSearch', 'webLinksSearch', 'xLinksSearch'],
    });
    expect(Object.keys(tools)).toEqual(['search', 'aiSearch', 'webLinksSearch', 'xLinksSearch']);
    for (const legacy of [tools.aiSearch, tools.webLinksSearch, tools.xLinksSearch]) {
      expect(legacy.description).toContain('existing customers only');
      await legacy.execute({ prompt: 'p' }, ctx);
    }
    expect(c.aiSearch).toHaveBeenCalledOnce();
    expect(c.aiWebLinksSearch).toHaveBeenCalledOnce();
    expect(c.aiXLinksSearch).toHaveBeenCalledOnce();
    expect(c.search).not.toHaveBeenCalled();
  });

  it('throws a clear error when no key is set, only at execute time', async () => {
    const saved = process.env.DESEARCH_API_KEY;
    delete process.env.DESEARCH_API_KEY;
    try {
      await expect(desearchTools().search.execute({ query: 'q' }, ctx)).rejects.toThrow(/DESEARCH_API_KEY/);
      const t = webSearch();
      await expect(t.execute!({ query: 'q', start: 0 }, ctx)).rejects.toThrow(/DESEARCH_API_KEY/);
    } finally {
      if (saved !== undefined) process.env.DESEARCH_API_KEY = saved;
    }
  });

  it('validates Search API input', () => {
    const t = search();
    expect(parse(t, { query: '  q  ' })).toEqual({ query: 'q' });
    for (const input of [
      { query: ' ' },
      { query: 'a'.repeat(2001) },
      { query: 'q', count: 5 },
      { query: 'q', mode: 'bad' },
    ]) {
      expect(() => parse(t, input)).toThrow();
    }
  });

  it('validates input', () => {
    expect(parse(aiSearch({ apiKey: 'x' }), { prompt: 'p' })).toEqual({ prompt: 'p' });
    expect(() => parse(aiSearch({ apiKey: 'x' }), { prompt: 'p', tools: [] })).toThrow();
    expect(() => parse(xSearch({ apiKey: 'x' }), { query: 'q', count: 500 })).toThrow();
    expect(() => parse(webCrawl({ apiKey: 'x' }), { url: 'not a url' })).toThrow();
  });
});

describe('execute maps input to desearch-js', () => {
  const c = fakeClient();
  const client = c as unknown as Desearch;

  it('uses the Search API and preserves its response', async () => {
    const input = { query: 'q', mode: 'fast', count: 15, highlights: false } as const;
    const result = await desearchTools({ client }).search.execute(input, ctx);
    expect(c.search).toHaveBeenCalledWith(input);
    expect(result).toEqual({ results: [{ title: 'Example', url: 'https://example.org' }] });
    await search({ client }).execute({ query: 'q' }, ctx);
    expect(c.search).toHaveBeenLastCalledWith({ query: 'q' });
  });

  it('keeps echoed credentials out of Search API errors', async () => {
    const apiKey = crypto.randomUUID();
    c.search.mockRejectedValueOnce(new Error(`HTTP 401: ${apiKey}`));
    await expect(desearchTools({ client, apiKey }).search.execute({ query: 'q' }, ctx))
      .rejects.toThrow(/^Desearch Search API failed \(HTTP 401\)\.$/);
  });

  it('aiSearch', async () => {
    await aiSearch({ client }).execute!(
      { prompt: 'p', tools: ['web', 'reddit'], resultType: 'ONLY_LINKS', dateFilter: 'PAST_WEEK' },
      ctx,
    );
    expect(c.aiSearch).toHaveBeenCalledWith({
      prompt: 'p',
      tools: ['web', 'reddit'],
      date_filter: 'PAST_WEEK',
      result_type: 'ONLY_LINKS',
      count: null,
    });
  });

  it('webSearch', async () => {
    const r = await webSearch({ client }).execute!({ query: 'q', start: 10 }, ctx);
    expect(c.webSearch).toHaveBeenCalledWith({ query: 'q', start: 10 });
    expect(r).toEqual({ data: [{ title: 'a', link: 'https://a', snippet: 's' }] });
  });

  it('webLinksSearch', async () => {
    await webLinksSearch({ client }).execute!({ prompt: 'p', tools: ['arxiv'], count: 10 }, ctx);
    expect(c.aiWebLinksSearch).toHaveBeenCalledWith({ prompt: 'p', tools: ['arxiv'], count: 10 });
  });

  it('xSearch', async () => {
    await xSearch({ client }).execute!({ query: 'q', sort: 'Latest', count: 5, user: 'u' }, ctx);
    expect(c.xSearch).toHaveBeenCalledWith({
      query: 'q',
      sort: 'Latest',
      user: 'u',
      start_date: null,
      end_date: null,
      lang: null,
      min_likes: null,
      count: 5,
    });
  });

  it('applies defaults when optional fields are omitted', async () => {
    await webSearch({ client }).execute!({ query: 'q' }, ctx);
    expect(c.webSearch).toHaveBeenLastCalledWith({ query: 'q', start: 0 });
    await xSearch({ client }).execute!({ query: 'q' }, ctx);
    expect(c.xSearch).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'Top', count: 20 }));
    await aiSearch({ client }).execute!({ prompt: 'p' }, ctx);
    expect(c.aiSearch).toHaveBeenLastCalledWith(
      expect.objectContaining({ tools: ['web'], result_type: 'LINKS_WITH_FINAL_SUMMARY' }),
    );
    await webCrawl({ client }).execute!({ url: 'https://desearch.ai' }, ctx);
    expect(c.extract).toHaveBeenLastCalledWith({ url: 'https://desearch.ai', format: 'text' });
  });

  it('xLinksSearch', async () => {
    await xLinksSearch({ client }).execute!({ prompt: 'p' }, ctx);
    expect(c.aiXLinksSearch).toHaveBeenCalledWith({ prompt: 'p', count: null });
  });

  it('webCrawl uses extract', async () => {
    const r = await webCrawl({ client }).execute!({ url: 'https://desearch.ai', format: 'text' }, ctx);
    expect(c.extract).toHaveBeenCalledWith({ url: 'https://desearch.ai', format: 'text' });
    expect(r).toBe('page text');
  });
});
