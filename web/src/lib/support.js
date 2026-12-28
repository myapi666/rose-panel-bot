import { apiRequest } from './api.js';
import { getTelegramInitData, openExternalUrl } from './telegram.js';

const CHAT_URL = 'https://saas.xibot.top/chat';
const SUPPORT_URL = 'https://saas.xibot.top/telegram/support';
const BRIDGE_URL = 'https://saas.xibot.top/api/telegram/bridge';

export function isSupportSite(site) {
  return site?.url === CHAT_URL || site?.url === SUPPORT_URL;
}

export function getSiteUrl(site) {
  return isSupportSite(site) ? SUPPORT_URL : site?.url;
}

export async function openSiteWithTelegramSupport(site, setOpening) {
  if (!isSupportSite(site) || !getTelegramInitData()) {
    openExternalUrl(getSiteUrl(site));
    return;
  }

  setOpening(true);
  try {
    const { ticket } = await apiRequest('/api/support/telegram', {
      method: 'POST', mode: 'same-origin', referrerPolicy: 'origin', timeoutMs: 10000,
    });
    if (typeof ticket !== 'string' || !ticket) throw new Error('Missing support ticket');

    // An in-place POST avoids placing credentials in URLs or opening a separate browser.
    document.getElementById('telegram-support-handoff')?.remove();
    const form = document.createElement('form');
    form.id = 'telegram-support-handoff';
    form.hidden = true;
    form.method = 'post';
    form.action = BRIDGE_URL;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'ticket';
    input.value = ticket;
    form.append(input);
    document.body.append(form);
    // Keep the form attached while the WebView starts navigation.
    form.submit();
  } finally {
    setOpening(false);
  }
}
