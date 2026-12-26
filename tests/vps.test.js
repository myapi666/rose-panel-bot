import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/worker/index.js';

const url = 'https://panel.test/api/vps/stock';
const catalogAt = 1798288912000;
const eventsAt = catalogAt + 1000;
const now = catalogAt + 60000;
const product = { id: '7', vendor: 'Example', name: 'LA 1G', price: '$3/mo | $30/yr', status: 'available' };
const snapshot = {
  catalogAt,
  eventsAt,
  health: { catalog: { phase: 'online' }, events: { phase: 'online' } },
  summary: { total: 1, available: 1, merchants: 1, preorder: 0, soldout: 0, unknown: 0 },
  products: [product],
  events: [{ item: '7', kind: 'restock', at: catalogAt }],
};

beforeEach(() => vi.spyOn(Date, 'now').mockReturnValue(now));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('DunHuoMiao public stock feed', () => {
  it('fetches only the fixed public URL and caches just the normalized result', async () => {
    const upstream = vi.fn(async () => Response.json(snapshot));
    vi.stubGlobal('fetch', upstream);
    const cache = new Map();
    vi.stubGlobal('caches', { default: {
      async put(key, response) { cache.set(key.url, response); },
      async match(key) { return cache.get(key.url); },
    } });
    const request = new Request(url + '?src=ignored', {
      headers: { Cookie: 'test=ignored', 'X-Telegram-Init-Data': 'ignored' },
    });
    const res = await worker.fetch(request, {}, { waitUntil: vi.fn() });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=30');
    expect(upstream.mock.calls[0][0]).toBe('https://vps.meuxi.com/api/snapshot');
    expect(upstream.mock.calls[0][1].headers).toEqual({ Accept: 'application/json' });
    expect(upstream.mock.calls[0][1].redirect).toBe('manual');
    const data = await res.json();
    expect(data.restocks).toEqual([{ id: '7', name: 'LA 1G', vendor: 'Example', price: '$3/mo', at: catalogAt }]);
    expect(await (await worker.fetch(new Request(url), {})).json()).toEqual(data);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('orders distinct in-stock products by latest event, ignoring sold, malformed and off-site entries', async () => {
    const ids = ['1', '2', '3', '../4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14'];
    const products = ids.map((id) => ({ ...product, id, url: 'https://untrusted.invalid/' }));
    products[0].status = 'soldout';
    products[2].name = {};
    products.push({ ...products[4] });
    const events = ids.map((item, i) => ({ item, kind: 'restock', at: catalogAt + i }));
    events.push({ item: '2', kind: 'soldout', at: catalogAt + 99 });
    events.push({ item: '5', kind: 'restock', at: catalogAt + 20 });
    const summary = { ...snapshot.summary, total: ids.length, available: ids.length - 1, soldout: 1 };
    vi.stubGlobal('fetch', async () => Response.json({ ...snapshot, products, events, summary }));
    const data = await (await worker.fetch(new Request(url), {})).json();
    expect(data.restocks.map((item) => item.id)).toEqual(['5', '14', '13', '12', '11', '10', '9', '8']);
    expect(data.restocks[0]).not.toHaveProperty('url');
  });

  it('checks feed times, sequences, canonical IDs and conflicting catalog rows', async () => {
    const at = catalogAt + 1;
    const products = ['1', '2', '3', '4', '5', '6', '7', ['8'], 9].map((id) => ({ ...product, id }));
    products.push({ ...product, id: '4', status: 'soldout' });
    const events = [
      { item: '1', kind: 'restock', at, seq: 1 },
      { item: '1', kind: 'soldout', at, seq: 2 },
      { item: '2', kind: 'restock', at, seq: 4 },
      { item: '2', kind: 'soldout', at, seq: 3 },
      { item: '3', kind: 'restock', at: now - 24 * 3600000 - 1 },
      { item: '4', kind: 'restock', at },
      { item: '5', kind: 'restock', at: eventsAt + 1 },
      { item: ['6'], kind: 'restock', at },
      { item: '7', kind: 'restock', at },
      { item: '7', kind: 'soldout', at },
      { item: '8', kind: 'restock', at },
      { item: '9', kind: 'restock', at: now - 24 * 3600000 },
    ];
    vi.stubGlobal('fetch', async () => Response.json({ ...snapshot, products, events }));
    const data = await (await worker.fetch(new Request(url), {})).json();
    expect(data.restocks.map(({ id }) => id)).toEqual(['2', '9']);
    expect(data.restocks[0].at).toBe(at);
  });

  it('keeps summary available and skips caching when either feed is stale', async () => {
    const snapshots = [
      { ...snapshot, eventsAt: now - 15 * 60000 - 1 },
      { ...snapshot, catalogAt: now - 15 * 60000 - 1 },
      { ...snapshot, health: { ...snapshot.health, events: { phase: 'offline' } } },
    ];
    const upstream = vi.fn(async () => Response.json(snapshots.shift() ?? snapshot));
    const put = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', upstream);
    vi.stubGlobal('caches', { default: { put, match: vi.fn().mockRejectedValue(new Error('cache unavailable')) } });
    const request = new Request(url);
    const ctx = { waitUntil: vi.fn() };
    for (let i = 0; i < 3; i++) {
      const res = await worker.fetch(request, {}, ctx);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toMatchObject({ summary: snapshot.summary, delayed: true, restocks: [] });
    }
    expect(put).not.toHaveBeenCalled();
    const res = await worker.fetch(request, {}, ctx);
    expect(await res.json()).toMatchObject({ delayed: false, restocks: [{ id: '7' }] });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('distinguishes no recent events from failures and logs only fixed categories', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json({ ...snapshot, events: [] }))
      .mockResolvedValueOnce(Response.json({ ...snapshot, summary: { ...snapshot.summary, total: -1 } }))
      .mockResolvedValueOnce(Response.redirect('https://untrusted.invalid/'))
      .mockResolvedValueOnce(new Response('unhandled stock response content', { status: 503 }))
      .mockResolvedValueOnce(new Response('unhandled stock response content'))
      .mockRejectedValueOnce(new Error('unhandled stock response content'));
    vi.stubGlobal('fetch', upstream);
    expect((await worker.fetch(new Request(url, { method: 'POST' }), {})).status).toBe(405);
    expect((await (await worker.fetch(new Request(url), {})).json()).restocks).toEqual([]);
    for (let i = 0; i < 5; i++) {
      const res = await worker.fetch(new Request(url), {});
      expect(res.status).toBe(502);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toEqual({ ok: false, error: 'Stock data unavailable' });
    }
    expect(warn.mock.calls).toEqual(
      ['invalid_snapshot', 'http', 'http', 'invalid_snapshot', 'network']
        .map((reason) => ['Failed to load VPS stock', reason])
    );
  });
});
