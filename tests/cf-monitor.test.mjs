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


test('the original cards get measured carrier latency and five-minute slots without private fields', async t => {
  const now = Date.UTC(2026, 0, 1, 0, 3);
  t.mock.method(Date, 'now', () => now);
  const nodes = [{
    id: 'private-id', name: 'Alpha', is_hidden: '0', last_updated: now - 1000,
    arch: 'x86_64', cpu_cores: 4, os: 'private-os', region: 'private-region',
    ping_ct: 38, loss_ct: 1, ping_cu: false, loss_cu: null, ping_cm: 0, loss_cm: 100,
    node_1: '192.0.2.17', ping_node_1: 48, loss_node_1: 0,
  }];
  const counts = { history: 0 };
  let cached = null;
  const expectCfg = { probe: { provider: 'json', url: endpoint, visibility: 'public', demoMode: false } };
  const env = { TOPIC_MAP: {
    get: async key => key === 'config:panel' ? structuredClone(expectCfg) : cached,
    put: async (key, val) => { if (key === 'cache:komari_probe') cached = JSON.parse(val); },
  } };
  t.mock.method(globalThis, 'fetch', async target => {
    if (target === endpoint) return Response.json(nodes);
    const url = new URL(target);
    assert.equal(url.origin + url.pathname, 'https://monitor.xibot.top/api/history/all');
    assert.equal(url.searchParams.get('id'), 'private-id');
    assert.equal(url.searchParams.get('hours'), '1');
    counts.history++;
    return Response.json([
      { timestamp: now - 3_600_000, ping_ct: 1, loss_ct: 0 },
      { timestamp: now - 600_000, ping_ct: 120, loss_ct: 30 },
      { timestamp: now - 120_000, ping_ct: 40, loss_ct: 4, ping_cm: 0, loss_cm: 100 },
      { timestamp: now - 60_000, ping_ct: 30, loss_ct: 0, ip_v4: '192.0.2.17' },
    ]);
  });

  const path = new URL('https://bot.xibot.top/api/probe');
  const get = () => handleApiRequest(new Request(path), env, path).then(r => r.json());
  const first = await get();
  assert.equal(first.nodes[0].arch, 'x86_64');
  assert.equal(first.nodes[0].cpuCores, 4);
  const [ct, cm] = first.nodes[0].latency;
  assert.equal(first.nodes[0].latency.length, 2);
  assert.equal(ct.name, '电信');
  assert.deepEqual([ct.avg, ct.min, ct.max, ct.latest, ct.loss], [63, 30, 120, 38, 1]);
  assert.equal(ct.slotMs, 300000);
  assert.equal(ct.slots.length, 12);
  assert.deepEqual(ct.slots.at(-1), [35, 2]);
  assert.equal(cm.name, '移动');
  assert.deepEqual(cm.slots.at(-1), [null, 100]);
  assert.doesNotMatch(JSON.stringify(first), /192\.0\.2|private-|"_key"/);

  cached.cachedAt -= 20000;
  const next = await get();
  assert.equal(counts.history, 1);
  assert.deepEqual(next.nodes[0].latency, first.nodes[0].latency);

  delete cached.cfMonitorVersion;
  await get();
  assert.equal(counts.history, 2);
  assert.equal(cached.cfMonitorVersion, 1);
});

test('monitor URL variants expose only public nodes without original IDs', async t => {
  const data = await probe(t, [
    { id: 'private-id', name: 'Alpha', is_hidden: 0 },
    { id: 'private-hidden', name: 'Hidden', is_hidden: 1 },
    { id: 'private-unknown', name: 'Unknown' },
  ], 'https://Monitor.xibot.top:443/api/servers/?format=json');
  assert.deepEqual(data.nodes.map(node => node.name), ['Alpha']);
  assert.doesNotMatch(JSON.stringify(data), /private-/);
});

test('other JSON feeds keep their ratio and byte conventions', async t => {
  const data = await probe(t, [{ name: 'Gamma', cpu: 0.3, ram_total: 512 }], 'https://example.org/api/servers');
  assert.equal(data.nodes[0].cpuUsage, 30);
  assert.equal(data.nodes[0].ramTotal, 512);
});
