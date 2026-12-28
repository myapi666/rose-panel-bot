// Local starter audio for a new panel. Owner-uploaded Telegram tracks take precedence.
const STARTER_TRACKS = [
  ['rose-at-dawn', '晨间玫瑰', 29],
  ['rain-on-the-eaves', '檐下微雨', 28],
  ['afterglow-on-the-river', '河畔余晖', 24],
].map(([id, title, duration]) => ({
  id, title, duration,
  performer: 'SoParse · 原创纯音乐',
  streamUrl: `/music/${id}.wav`,
  local: true,
}));

export function resolvePanelTracks(music) {
  if (!music || music.enabled === false) return [];
  if (Array.isArray(music.tracks) && music.tracks.length) return music.tracks;
  return STARTER_TRACKS;
}
