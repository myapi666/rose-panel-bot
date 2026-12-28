import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import TicketTab from '../web/src/components/TicketTab.jsx';
import { getMemberTicket } from '../src/worker/checkin.js';
import { DEFAULT_CONFIG } from '../src/worker/config.js';

it('shows public contact links once in both the personal card and the signed-in community ticket', async () => {
  const community = { ...DEFAULT_CONFIG.community, enableCheckin: true };
  const config = { ...DEFAULT_CONFIG, community };
  const env = { TOPIC_MAP: { get: async () => null } };
  const checkin = await getMemberTicket(env, { id: 12345, first_name: 'Visitor' }, community);
  expect(checkin.level.current.level).toBe(1);
  for (const ticket of [null, checkin]) {
    const view = renderToStaticMarkup(React.createElement(TicketTab, {
      data: { config, isAdmin: false, checkin: ticket },
    }));
    expect(view.match(/联系与社交/g)).toHaveLength(1);
    expect(view).toContain('Telegram 私聊');
    expect(view).toContain('GitHub');
  }
});
