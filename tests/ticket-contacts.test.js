import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import TicketTab from '../web/src/components/TicketTab.jsx';
import { getMemberTicket } from '../src/worker/checkin.js';
import { DEFAULT_CONFIG } from '../src/worker/config.js';
import { getSiteUrl, openSiteWithTelegramSupport } from '../web/src/lib/support.js';
import { getLaunchTarget, openExternalUrl, telegramShareUrl } from '../web/src/lib/telegram.js';

it('opens shared card links in the profile unless a tab is specified', () => {
  vi.stubGlobal('window', { location: { search: '' }, Telegram: { WebApp: { initDataUnsafe: { start_param: 'src_link' } } } });
  try {
    expect(getLaunchTarget().tab).toBe('profile');
    window.location.search = '?tab=vps';
    expect(getLaunchTarget().tab).toBe('vps');
    window.Telegram = undefined;
    window.location.search = '?src=link';
    expect(getLaunchTarget().tab).toBe('profile');
    window.location.search = '?src=link&tab=vps';
    expect(getLaunchTarget().tab).toBe('vps');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('shows public contact links once in both the personal card and the signed-in community ticket', async () => {
  const community = { ...DEFAULT_CONFIG.community, enableCheckin: true };
  const config = { ...DEFAULT_CONFIG, community, bot: { ...DEFAULT_CONFIG.bot, username: 'meuxibot' } };
  const env = { TOPIC_MAP: { get: async () => null } };
  const checkin = await getMemberTicket(env, { id: 12345, first_name: 'Visitor' }, community);
  expect(checkin.level.current.level).toBe(1);
  for (const ticket of [null, checkin]) {
    const view = renderToStaticMarkup(React.createElement(TicketTab, {
      data: { config, isAdmin: false, checkin: ticket },
    }));
    expect(view.match(/联系与社交/g)).toHaveLength(1);
    expect(view).toContain('Telegram 私聊');
    expect(view).toContain('href="https://t.me/meuxibot"');
    expect(view).not.toContain('aria-label="分享到 Telegram"');
    expect(view.match(/<\/svg>\s*分享(?:名片)?<\/button>/g)).toHaveLength(1);
    expect(view).toContain('GitHub');
  }
});

it('opens the dedicated support page and Telegram share link in a browser without initData', async () => {
  const openLink = vi.fn();
  const open = vi.fn();
  vi.stubGlobal('window', { open, Telegram: { WebApp: { initData: '', openTelegramLink: openLink } } });
  try {
    const supportSite = { url: 'https://saas.xibot.top/chat' };
    expect(getSiteUrl(supportSite)).toBe('https://saas.xibot.top/telegram/support');
    await openSiteWithTelegramSupport(supportSite, vi.fn());
    expect(open).toHaveBeenCalledWith('https://saas.xibot.top/telegram/support', '_blank', 'noopener,noreferrer');
    const share = telegramShareUrl('https://t.me/meuxibot/panel?startapp=src_link');
    expect(new URL(share).searchParams.get('url')).toBe('https://t.me/meuxibot/panel?startapp=src_link');
    openExternalUrl(share);
    expect(open).toHaveBeenLastCalledWith(share, '_blank', 'noopener,noreferrer');
    expect(openLink).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
