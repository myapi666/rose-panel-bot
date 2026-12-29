// One issue per Shanghai calendar day. Anchor to the published feed, even before today's release.
const ISSUE_LIMIT = 30;
const DAY_MS = 86_400_000;
const FEED = 'https://60s.xibot.top/v2/60s';

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function respond(status, data = null) {
  return Response.json({ code: status, data }, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function getIssue(day, signal) {
  const response = await fetch(day ? FEED + '?date=' + day : FEED, {
    signal, redirect: 'manual', cache: 'no-store',
  });
  if (day && (response.status === 404 || response.status === 410)) return null;
  if (!response.ok) throw new Error('Feed unavailable');
  const { code, data } = await response.json();
  if (day && response.status === 200 && (code === 404 || code === 410)) return null;
  if (code !== 200 || !validDate(data?.date) || !Array.isArray(data.news) || !data.news.length) {
    throw new Error('Invalid feed');
  }
  return data;
}

export async function handleDaily(url) {
  const dates = url.searchParams.getAll('date');
  const date = dates[0];
  if (dates.length > 1 || (dates.length && !validDate(date))) return respond(400);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    // The upstream worker may be redeployed independently. Never trust its retention settings.
    const current = await getIssue(null, controller.signal);
    const latest = current.date;
    if (latest > new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)) return respond(502);
    const first = new Date(Date.parse(latest) - (ISSUE_LIMIT - 1) * DAY_MS).toISOString().slice(0, 10);
    const range = { latest, first, limit: ISSUE_LIMIT };
    if (date && date < first) return respond(410, range);
    if (date && date > latest) return respond(404, range);

    const issue = !date || date === latest ? current : await getIssue(date, controller.signal);
    // The feed may substitute yesterday when a requested day is missing.
    if (date && issue?.date !== date) return respond(404, range);
    const news = issue.news
      .map(item => typeof item === 'string' ? item : item?.title)
      .filter(title => typeof title === 'string' && title.trim());
    if (!news.length) return respond(502);
    return respond(200, {
      ...range, date: issue.date, news,
      tip: typeof issue.tip === 'string' ? issue.tip : '',
      updated: typeof issue.updated === 'string' ? issue.updated : '',
    });
  } catch {
    return respond(502);
  } finally {
    clearTimeout(timeout);
  }
}
