import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { handleDaily } from '../src/worker/daily.js';

const feed = 'https://60s.xibot.top/v2/60s';
const call = query => handleDaily(new URL('/api/daily' + query, 'https://bot.xibot.top'));
const issue = date => Response.json({
  code: 200,
  data: { date, news: ['新闻一', { title: '新闻二', link: 'not-public' }], tip: '微语', image: 'not-public' },
});

test('the panel enforces 30 issues on a stock upstream with no retention fields', async t => {
  let latest = '2024-03-01';
  const log = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    log.push(url);
    return issue(new URL(url).searchParams.get('date') || latest);
  });
  const res = await call('');
  const { data } = await res.json();
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(data, {
    date: latest, latest, first: '2024-02-01', limit: 30,
    news: ['新闻一', '新闻二'], tip: '微语', updated: '',
  });
  assert.equal((await call('?date=2024-02-01')).status, 200);
  assert.equal(log.at(-1), feed + '?date=2024-02-01');
  // Midnight alone cannot expire a date. Only the next published issue moves the window.
  latest = '2024-03-02';
  const expired = await call('?date=2024-02-01');
  assert.equal(expired.status, 410);
  assert.deepEqual((await expired.json()).data, { latest, first: '2024-02-02', limit: 30 });
  assert.equal(log.at(-1), feed);
  assert.equal(log.filter(url => url.includes('?date=')).length, 1);
  assert.equal((await call('?date=2024-03-03')).status, 404);
  assert.equal(log.at(-1), feed);
  latest = '2025-01-01';
  assert.equal((await (await call('')).json()).data.first, '2024-12-03');
});

test('invalid dates never reach upstream, and missing dates cannot be mislabeled', async t => {
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    requests++;
    return issue('2024-04-01');
  });
  for (const query of ['?date=', '?date=2024-02-31', '?date=2024-03-01&date=2024-03-02', '?date=abc']) {
    assert.equal((await call(query)).status, 400);
  }
  assert.equal(requests, 0);
  assert.equal((await call('?date=2024-03-30')).status, 404);
  assert.equal(requests, 2);
});

test('missing historical issues return the range while upstream failures return 502', async t => {
  const responses = [
    new Response(null, { status: 404 }),
    new Response(null, { status: 410 }),
    Response.json({ code: 404 }),
    new Response(null, { status: 503 }),
  ];
  t.mock.method(globalThis, 'fetch', async url => url === feed ? issue('2024-04-01') : responses.shift());
  for (const status of [404, 404, 404, 502]) {
    const res = await call('?date=2024-03-30');
    assert.equal(res.status, status);
    if (status === 404) assert.equal((await res.json()).data.latest, '2024-04-01');
  }
});

test('feed errors never leak or cache upstream responses', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('unavailable', { status: 503 }));
  const failed = await call('');
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get('cache-control'), 'no-store');
  assert.equal((await failed.json()).data, null);
});

test('the page uses the panel endpoint and does not persist issue history', () => {
  const html = readFileSync(new URL('../web/public/60s/index.html', import.meta.url), 'utf8');
  const source = html.match(/<script>([\s\S]+?)<\/script>/)[1];
  new Script(source);
  assert.match(source, /fetch\('\/api\/daily'/);
  assert.match(source, /current<=first/);
  assert.match(source, /length:d.limit/);
  assert.match(source, /image\/png/);
  assert.ok(source.includes("'https://bot.xibot.top/60s/?date='+current"));
  assert.ok(!source.includes('https://xibot.top/60s'));
  assert.doesNotMatch(source, /(?:localStorage|indexedDB|sessionStorage|60s\.xibot\.top)/);
});
