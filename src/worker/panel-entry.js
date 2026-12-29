import { tgCall } from './telegram.js';

export const PANEL_ORIGIN = 'https://bot.xibot.top';
const MENU_REV = 'bot:meuxi_menu_v1';

function isOwnerPanel(env) {
  return String(env.BOT_USERNAME || '').replace(/^@/, '').toLowerCase() === 'meuxibot' &&
    env.APP_SHORT_NAME === 'panel';
}

export function redirectLegacyPanel(request, url, env) {
  if (request.method !== 'GET' || !['/', '/index.html'].includes(url.pathname) ||
      !url.hostname.endsWith('.workers.dev') || !isOwnerPanel(env)) return null;
  // No fragment in Location. The browser inherits Telegram's launch fragment
  // without the Worker receiving it or copying it into a query parameter.
  return new Response(null, {
    status: 302,
    headers: { Location: PANEL_ORIGIN + '/' + url.search, 'Cache-Control': 'no-store' },
  });
}

export function chatMenuButton(origin) {
  return { type: 'web_app', text: '个人面板', web_app: { url: origin + '/' } };
}

// Changing siteOrigin in KV alone doesn't update Telegram's default chat menu.
export async function migratePanelMenu(env) {
  if (!isOwnerPanel(env) || !env.BOT_TOKEN || !env.TOPIC_MAP || await env.TOPIC_MAP.get(MENU_REV)) return;
  const cfg = await env.TOPIC_MAP.get('config:panel', 'json');
  if (cfg?.siteOrigin !== PANEL_ORIGIN || cfg.pmBot?.showChatMenuButton === false) return;
  const read = async () => (await tgCall(env, 'getChatMenuButton')).result;
  const current = await read();
  const desired = chatMenuButton(PANEL_ORIGIN);
  const correct = (button) => button?.type === 'web_app' && button.web_app?.url === desired.web_app.url;
  let state = 'verified';
  if (!correct(current)) {
    if (!current?.type) throw new Error('Missing menu button type');
    const legacy = current.type === 'web_app' && /^https:\/\/rose-panel-bot\.[a-z0-9-]+\.workers\.dev\/?$/i.test(current.web_app?.url);
    if (current.type !== 'default' && !legacy) {
      await env.TOPIC_MAP.put(MENU_REV, 'custom');
      return;
    }
    await tgCall(env, 'setChatMenuButton', { menu_button: desired });
    if (!correct(await read())) throw new Error('Menu verification failed');
    state = legacy ? 'updated-legacy' : 'enabled';
  }
  await env.TOPIC_MAP.put(MENU_REV, state);
}
