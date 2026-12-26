const SNAPSHOT_URL = 'https://vps.meuxi.com/api/snapshot';
const RESTOCK_LIMIT = 8;
const RESTOCK_WINDOW_MS = 24 * 60 * 60 * 1000;
const FEED_MAX_AGE_MS = 15 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;

function validTime(value) {
  return Number.isSafeInteger(value) && value >= 1e12 && value < 1e13;
}

function stockId(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? value : null;
}

function displayText(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function isLaterEvent(event, previous) {
  if (event.at !== previous.at) return event.at > previous.at;
  if (Number.isSafeInteger(event.seq) && event.seq > 0
      && Number.isSafeInteger(previous.seq) && previous.seq > 0
      && event.seq !== previous.seq) {
    return event.seq > previous.seq;
  }
  // If the feed cannot order simultaneous changes, avoid claiming stock.
  return event.kind === 'soldout' && previous.kind !== 'soldout';
}

function summarizeStock(snapshot, now) {
  const { summary, catalogAt, eventsAt, products, events, health } = snapshot ?? {};
  if (!validTime(catalogAt) || catalogAt > now + CLOCK_SKEW_MS
      || !Array.isArray(products) || !Array.isArray(events)) {
    throw new Error('Invalid stock snapshot');
  }
  const counts = {};
  for (const key of ['total', 'merchants', 'available', 'preorder', 'soldout', 'unknown']) {
    const value = summary?.[key];
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid stock count');
    counts[key] = value;
  }
  if (counts.available + counts.preorder + counts.soldout + counts.unknown !== counts.total) {
    throw new Error('Inconsistent stock totals');
  }

  const delayed = !validTime(eventsAt) || eventsAt > now + CLOCK_SKEW_MS
    || now - Math.min(catalogAt, eventsAt) > FEED_MAX_AGE_MS
    || health?.catalog?.phase !== 'online' || health?.events?.phase !== 'online';
  const restocks = [];
  if (!delayed) {
    // A product may sell out again before the catalog refreshes.
    const latest = new Map();
    for (const event of events) {
      const id = stockId(event?.item);
      if (!id || !validTime(event.at) || event.at < now - RESTOCK_WINDOW_MS
          || event.at > eventsAt || !['restock', 'soldout'].includes(event.kind)) continue;
      const previous = latest.get(id);
      if (!previous || isLaterEvent(event, previous)) latest.set(id, event);
    }

    const unavailable = new Set();
    for (const product of products) {
      const id = stockId(product?.id);
      if (id && product.status !== 'available') unavailable.add(id);
    }
    for (const product of products) {
      if (product?.status !== 'available') continue;
      const id = stockId(product.id);
      const event = latest.get(id);
      if (event?.kind !== 'restock' || unavailable.has(id)) continue;
      const vendor = displayText(product.vendor, 60);
      const name = displayText(product.name, 140);
      if (!vendor || !name) continue;
      const price = displayText(product.price, 100).split('|')[0].trim();
      restocks.push({ id, vendor, name, price, at: event.at });
      latest.delete(id);
    }
  }
  restocks.sort((a, b) => b.at - a.at);
  return {
    ok: true,
    summary: counts,
    catalogAt,
    delayed,
    restocks: restocks.slice(0, RESTOCK_LIMIT),
  };
}

function unavailableResponse(reason) {
  console.warn('Failed to load VPS stock', reason);
  return Response.json(
    { ok: false, error: 'Stock data unavailable' },
    { status: 502, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function handleVpsStock(origin, ctx) {
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(`${origin}/api/vps/stock`);
  const cached = await cache?.match(cacheKey).catch(() => null);
  if (cached) return cached;

  let upstream;
  try {
    upstream = await fetch(SNAPSHOT_URL, {
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    return unavailableResponse('network');
  }
  if (!upstream.ok) return unavailableResponse('http');

  let data;
  try {
    data = summarizeStock(await upstream.json(), Date.now());
  } catch {
    return unavailableResponse('invalid_snapshot');
  }
  const response = Response.json(data, {
    headers: { 'Cache-Control': data.delayed ? 'no-store' : 'public, max-age=30' },
  });
  if (!data.delayed && cache && ctx?.waitUntil) {
    ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
  }
  return response;
}
