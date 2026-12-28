import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolvePanelTracks } from '../web/src/lib/panelMusic.js';

test('starter audio plays locally until the owner adds tracks and honors the music switch', () => {
  assert.deepEqual(resolvePanelTracks(null), []);
  assert.deepEqual(resolvePanelTracks({ enabled: false, tracks: [] }), []);
  const own = [{ id: 'owner', streamUrl: '/api/music/stream/owner' }];
  assert.equal(resolvePanelTracks({ enabled: true, tracks: own }), own);
  const starter = resolvePanelTracks({ enabled: true, tracks: [] });
  assert.deepEqual(starter.map(track => track.id), ['rose-at-dawn', 'rain-on-the-eaves', 'afterglow-on-the-river']);
  for (const track of starter) {
    assert.equal(track.local, true);
    const bytes = readFileSync(new URL('../web/public' + track.streamUrl, import.meta.url));
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString(), 'WAVE');
    assert.ok(bytes.length > 100_000);
  }
});
