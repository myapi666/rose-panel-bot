import assert from 'node:assert/strict';
import test from 'node:test';
import { handleApiRequest } from '../src/worker/api.js';

const endpoint = 'https://monitor.xibot.top/api/servers';

async function probe(t, servers, url = endpoint) {
  const settings = { probe: { provider: 'json', url, visibility: 'public', demoMode: false } };
  const env = { TOPIC_MAP: {
    get: async key => key === 'config:panel' ? structuredClone(settings) : null,
    put: async () => {},
  } };
  t.mock.method(globalThis, 'fetch', async target => {
    assert.equal(target, url);
    return Response.json({ servers });
  });
  const path = new URL('https://bot.xibot.top/api/probe');
  const response = await handleApiRequest(new Request(path), env, path);
  assert.equal(response.status, 200);
  return response.json();
}

test('the public monitor reports heartbeat, units and totals without exposing private fields', async t => {
  const now = Date.UTC(2026, 0, 1);
  t.mock.method(Date, 'now', () => now);
  const row = {
    id: 'private-id', name: 'Alpha', is_hidden: '0', timestamp: now - 86400000,
    last_updated: now - 12000, boot_time: String(now - 72000),
    cpu: '0.30', load_avg: '1.02 0.54 0.30', ram_total: 2048, ram_used: 512,
    disk_total: 4096, disk_used: 2048, net_in_speed: 41, net_out_speed: 42, net_rx: 4100, net_tx: 4200,
    ip_v4: '192.0.2.17', ip_v6: '2001:db8::1', price: 9, billing: { note: 'private-bill' },
    apiKey: 'private-key', os: 'private-os', tags: 'private-tag', group: 'private-group',
  };
  const data = await probe(t, [
    row,
    { ...row, id: 'private-old', name: 'Beta', last_updated: now - 300000, timestamp: now },
    { ...row, id: 'private-hidden', name: 'private-name', is_hidden: '1' },
    { ...row, name: 'private-unknown', is_hidden: undefined },
  ]);
  assert.equal(data.demo, false);
  assert.equal(data.protocol, 'json');
  assert.equal(data.summary.total, 2);
  assert.equal(data.summary.online, 1);
  assert.equal(data.summary.totalNetUp, 42);
  assert.equal(data.nodes.length, 2);
  const [a, b] = data.nodes;
  assert.equal(a.name, 'Alpha');
  assert.ok(a.online && !b.online);
  assert.ok(a.uuid && a.uuid !== b.uuid);
  assert.equal(a.updatedAt, new Date(now - 12000).toISOString());
  assert.equal(a.uptime, 60);
  assert.equal(a.cpuUsage, 0.3);
  assert.equal(a.load1, 1.02);
  assert.equal(a.ramTotal, 2 ** 31);
  assert.equal(a.ramUsage, 25);
  assert.equal(a.diskUsed, 2 ** 31);
  assert.equal(a.diskUsage, 50);
  assert.deepEqual([a.netDown, a.netUp, a.totalDown, a.totalUp], [41, 42, 4100, 4200]);
  assert.doesNotMatch(JSON.stringify(data), /private-|ip_v[46]|192\.0\.2|2001:db8|billing|price|apiKey/);
});

test('IP labels are masked and missing heartbeats are offline', async t => {
  const data = await probe(t, ['v4 192.0.2.17', 'v6 [2001:db8::1]', '::1'].map((name, id) => ({
    name, id, is_hidden: false, cpu: 1, ram_used: 30, last_updated: null,
  })));
  assert.equal(data.summary.total, 3);
  assert.equal(data.summary.online, 0);
  assert.doesNotMatch(JSON.stringify(data.nodes), /192\.0\.2|2001:db8|::1/);
});

test('other JSON feeds keep their ratio and byte conventions', async t => {
  const data = await probe(t, [{ name: 'Gamma', cpu: 0.3, ram_total: 512 }], 'https://example.org/api/servers');
  assert.equal(data.nodes[0].cpuUsage, 30);
  assert.equal(data.nodes[0].ramTotal, 512);
});
