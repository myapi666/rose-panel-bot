import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { createTelegramBridgeTicket, handleSupportTicket } from '../src/worker/support-ticket.js';
import { migratePanelMenu, redirectLegacyPanel } from '../src/worker/panel-entry.js';

const env = { BOT_TOKEN: 'test-bot-token', TELEGRAM_BRIDGE_SECRET: 'test-bridge-secret' };
const origin = 'https://bot.xibot.top';
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();

function initData(time) {
  const user = JSON.stringify({ id: 12345, first_name: '测试' });
  const data = new URLSearchParams({ auth_date: String(time), user });
  data.set('hash', hmac(hmac('WebAppData', env.BOT_TOKEN), `auth_date=${time}\nuser=${user}`).toString('hex'));
  return data.toString();
}

function request(data, inputOrigin = origin, fetchSite = null) {
  const headers = { 'X-Telegram-Init-Data': data };
  if (inputOrigin !== null) headers.Origin = inputOrigin;
  if (fetchSite !== null) headers['Sec-Fetch-Site'] = fetchSite;
  return new Request(origin + '/api/support/telegram', {
    method: 'POST',
    headers,
  });
}

test('a support ticket signs only a stable ID, timestamp, and random nonce', async () => {
  const ticket = await createTelegramBridgeTicket(12345, env.TELEGRAM_BRIDGE_SECRET, 1000);
  const [version, id, issuedAt, nonce, signature] = ticket.split('.');
  assert.equal(version, 'rose-support-v1');
  assert.equal(id, '12345');
  assert.equal(issuedAt, '1000');
  assert.match(nonce, /^[0-9a-f-]{36}$/);
  assert.equal(signature, hmac(env.TELEGRAM_BRIDGE_SECRET, [version, id, issuedAt, nonce].join('.')).toString('hex'));
  assert.notEqual(ticket, await createTelegramBridgeTicket(12345, env.TELEGRAM_BRIDGE_SECRET, 1000));
});

test('only fresh signed Telegram data on the panel origin issues a ticket', async () => {
  const now = Math.floor(Date.now() / 1000);
  const good = initData(now);
  const valid = await handleSupportTicket(request(good), env);
  assert.equal(valid.status, 200);
  assert.equal(valid.headers.get('Cache-Control'), 'no-store');
  assert.match((await valid.json()).ticket, /^rose-support-v1\.12345\./);
  assert.equal((await handleSupportTicket(request(good, 'https://bad.example'), env)).status, 403);
  for (const data of ['', good.replace('12345', '99999'), initData(now + 60), initData(now - 3601)]) {
    assert.equal((await handleSupportTicket(request(data), env)).status, 401);
  }
});

test('WebViews with an absent or null Origin still need a fresh Telegram signature', async () => {
  const signed = initData(Math.floor(Date.now() / 1000));
  for (const header of [null, 'null']) {
    assert.equal((await handleSupportTicket(request(signed, header), env)).status, 200);
    assert.equal((await handleSupportTicket(request(signed, header, 'same-origin'), env)).status, 200);
    assert.equal((await handleSupportTicket(request(signed, header, 'cross-site'), env)).status, 403);
    const denied = await handleSupportTicket(request('invalid', header), env);
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).code, 'SUPPORT_TELEGRAM_AUTH');
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
  }
  const preflight = new Request(origin + '/api/support/telegram', {
    method: 'OPTIONS', headers: { Origin: 'null', 'Access-Control-Request-Headers': 'x-telegram-init-data' },
  });
  assert.equal((await handleSupportTicket(preflight, env)).status, 405);
});

test('old panel URLs redirect only the owner page and keep launch parameters', () => {
  const owner = { BOT_USERNAME: '@meuxibot', APP_SHORT_NAME: 'panel' };
  const old = 'https://rose-panel-bot.test.workers.dev';
  const redirect = (url, bindings = owner, method = 'GET') =>
    redirectLegacyPanel(new Request(url, { method }), new URL(url), bindings);
  const result = redirect(old + '/?startapp=src_menu#tgWebAppData=signed');
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('Location'), origin + '/?startapp=src_menu');
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(redirect(old + '/', { ...owner, BOT_USERNAME: 'otherbot' }), null);
  assert.equal(redirect(old + '/', owner, 'POST'), null);
  assert.equal(redirect(old + '/webhook'), null);
  assert.equal(redirect(origin + '/'), null);
});

test('Telegram menu migration verifies the new target and preserves custom buttons', async (t) => {
  let cfg = { siteOrigin: origin, pmBot: { showChatMenuButton: true } };
  let result = { type: 'web_app', web_app: { url: 'https://rose-panel-bot.test.workers.dev/' } };
  let marker;
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/setChatMenuButton')) {
      result = JSON.parse(options.body).menu_button;
      writes++;
      return Response.json({ ok: true, result: true });
    }
    assert.ok(url.endsWith('/getChatMenuButton'));
    return Response.json({ ok: true, result });
  });
  const bindings = { ...env, BOT_USERNAME: 'meuxibot', APP_SHORT_NAME: 'panel', TOPIC_MAP: {
    get: async (key) => key === 'config:panel' ? cfg : marker,
    put: async (_key, value) => { marker = value; },
  } };
  await migratePanelMenu(bindings);
  assert.equal(result.web_app.url, origin + '/');
  assert.equal(marker, 'updated-legacy');
  await migratePanelMenu(bindings);
  assert.equal(writes, 1);

  marker = undefined;
  result = { type: 'web_app', web_app: { url: 'https://custom.example/' } };
  await migratePanelMenu(bindings);
  assert.equal(marker, 'custom');
  assert.equal(writes, 1);

  marker = undefined;
  cfg = { ...cfg, pmBot: { showChatMenuButton: false } };
  await migratePanelMenu(bindings);
  assert.equal(marker, undefined);
  assert.equal(writes, 1);

  cfg.pmBot.showChatMenuButton = true;
  result = { type: 'commands' };
  await migratePanelMenu(bindings);
  assert.equal(marker, 'custom');
  assert.equal(writes, 1);

  marker = undefined;
  result = { type: 'default' };
  await migratePanelMenu(bindings);
  assert.equal(result.web_app.url, origin + '/');
  assert.equal(marker, 'enabled');
  assert.equal(writes, 2);
});
