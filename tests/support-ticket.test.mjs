import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { createTelegramBridgeTicket, handleSupportTicket } from '../src/worker/support-ticket.js';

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
