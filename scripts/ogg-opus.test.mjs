import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readWebmOpus, writeOggOpus, oggOpusSeconds, oggCrc, opusPacketSamples, isOgg } from '../src/services/oggOpus.ts';

const fixture = (name) => new Uint8Array(readFileSync(new URL('./fixtures/' + name, import.meta.url)));

/** Each Ogg page with its stored CRC and the CRC computed over the page with that field zeroed. */
function pages(b) {
  const out = [];
  let p = 0;
  while (p + 27 <= b.length) {
    const nseg = b[p + 26];
    let body = 0;
    for (let i = 0; i < nseg; i++) body += b[p + 27 + i];
    const page = b.slice(p, p + 27 + nseg + body);
    const dv = new DataView(page.buffer);
    const stored = dv.getUint32(22, true);
    dv.setUint32(22, 0, true);
    out.push({ flags: page[5], stored, computed: oggCrc(page) });
    p += page.length;
  }
  return out;
}

test('CRC matches pages written by ffmpeg', () => {
  const ref = pages(fixture('voice-ffmpeg.ogg'));
  assert.ok(ref.length >= 3);
  for (const pg of ref) assert.equal(pg.computed, pg.stored);
});

test('a live WebM recording (unknown sizes) becomes Ogg Opus with the right length', () => {
  const opus = readWebmOpus(fixture('voice-live.webm'));
  assert.ok(opus);
  assert.equal(new TextDecoder().decode(opus.head.subarray(0, 8)), 'OpusHead');
  assert.equal(opus.packets.length, 126);
  const ogg = writeOggOpus(opus.head, opus.packets);
  assert.ok(isOgg(ogg.data));
  assert.ok(Math.abs(ogg.seconds - 2.5) < 0.05, String(ogg.seconds));
  assert.equal(oggOpusSeconds(ogg.data), ogg.seconds);
  const list = pages(ogg.data);
  for (const pg of list) assert.equal(pg.computed, pg.stored);
  assert.equal(list[0].flags, 0x02); // first page starts the stream
  assert.equal(list.at(-1).flags, 0x04); // last page ends it
});

test('not WebM Opus: no packets', () => {
  assert.equal(readWebmOpus(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80])), null);
  assert.equal(readWebmOpus(new Uint8Array(16)), null);
  assert.equal(oggOpusSeconds(new Uint8Array(16)), null);
});

test('Opus TOC: samples per packet', () => {
  assert.equal(opusPacketSamples(new Uint8Array([0xf8])), 960); // CELT 20 ms, one frame
  assert.equal(opusPacketSamples(new Uint8Array([0xf9])), 1920); // two frames
  assert.equal(opusPacketSamples(new Uint8Array([0xfb, 0x03])), 2880); // code 3, three frames
  assert.equal(opusPacketSamples(new Uint8Array([0x18])), 2880); // SILK 60 ms
  assert.equal(opusPacketSamples(new Uint8Array([])), 0);
});
