// Local starter audio for a new panel. Owner-uploaded Telegram tracks take precedence.
const STARTER_TRACKS = [{
  id: 'rose-at-dawn',
  title: '晨间玫瑰',
  performer: 'SoParse · 原创纯音乐',
  duration: 29,
  streamUrl: '/music/rose-at-dawn.wav',
  local: true,
}];

export function resolvePanelTracks(music) {
  if (!music || music.enabled === false) return [];
  if (Array.isArray(music.tracks) && music.tracks.length) return music.tracks;
  return STARTER_TRACKS;
}
