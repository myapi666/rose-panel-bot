import { verifyTelegramInitData } from './auth.js';

const encoder = new TextEncoder();

export async function createTelegramBridgeTicket(userId, secret, now = Math.floor(Date.now() / 1000)) {
  const nonce = crypto.randomUUID();
  const payload = `rose-support-v1.${userId}.${now}.${nonce}`;
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
  const signature = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${payload}.${signature}`;
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleSupportTicket(request, env) {
  if (request.method !== 'POST') return json({ ok: false }, 405);

  const source = new URL(request.url).origin;
  if (source !== 'https://bot.xibot.top' || request.headers.get('Origin') !== source) {
    return json({ ok: false }, 403);
  }

  const initData = request.headers.get('X-Telegram-Init-Data');
  if (!initData || initData.length > 8192) return json({ ok: false }, 401);
  if (!env.BOT_TOKEN || !env.TELEGRAM_BRIDGE_SECRET) return json({ ok: false }, 503);

  const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN, 3600);
  const id = verified.user?.id;
  if (!verified.ok || !Number.isSafeInteger(id) || id < 1 ||
      !Number.isInteger(verified.authDate) || verified.authDate > Date.now() / 1000 + 30) {
    return json({ ok: false }, 401);
  }

  const ticket = await createTelegramBridgeTicket(id, env.TELEGRAM_BRIDGE_SECRET);
  return json({ ok: true, ticket });
}
