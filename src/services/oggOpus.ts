/**
 * Voice notes for WhatsApp and Telegram must be Ogg Opus. Chromium's MediaRecorder writes Opus in a
 * WebM container, so the recording is repacked here: the Opus packets are copied as they are into Ogg
 * pages (no re-encoding), with the granule positions the players need for the length.
 */

const OGG_MAGIC = [0x4f, 0x67, 0x67, 0x53]; // "OggS"
const WEBM_MAGIC = [0x1a, 0x45, 0xdf, 0xa3]; // EBML header

const ID = {
  Segment: 0x18538067,
  Cluster: 0x1f43b675,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  TrackNumber: 0xd7,
  CodecID: 0x86,
  CodecPrivate: 0x63a2,
  Audio: 0xe1,
  Channels: 0x9f,
  BlockGroup: 0xa0,
  Block: 0xa1,
  SimpleBlock: 0xa3,
};
// Containers whose children are read in place (they may have an unknown size in a live recording).
const MASTERS = new Set([ID.Segment, ID.Cluster, ID.Tracks, ID.TrackEntry, ID.BlockGroup, ID.Audio]);

const startsWith = (b: Uint8Array, magic: number[]) => magic.every((v, i) => b[i] === v);
export const isOgg = (b: Uint8Array) => startsWith(b, OGG_MAGIC);
export const isWebm = (b: Uint8Array) => startsWith(b, WEBM_MAGIC);

/** EBML variable-length integer at p: [value, length]; value -1 means "unknown size". */
function vint(b: Uint8Array, p: number, keepMarker: boolean): [number, number] | null {
  const first = b[p];
  if (first === undefined || first === 0) return null;
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || p + len > b.length) return null;
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = value === (0xff >> len);
  for (let i = 1; i < len; i++) {
    value = value * 256 + b[p + i];
    if (b[p + i] !== 0xff) allOnes = false;
  }
  return [!keepMarker && allOnes ? -1 : value, len];
}

/** Samples (at 48 kHz) in one Opus packet, from its TOC byte (RFC 6716, section 3.1). */
export function opusPacketSamples(packet: Uint8Array): number {
  if (packet.length === 0) return 0;
  const toc = packet[0];
  const config = toc >> 3;
  let frameUs: number;
  if (config < 12) frameUs = [10_000, 20_000, 40_000, 60_000][config & 3];
  else if (config < 16) frameUs = [10_000, 20_000][config & 1];
  else frameUs = [2_500, 5_000, 10_000, 20_000][config & 3];
  const code = toc & 3;
  const frames = code === 0 ? 1 : code < 3 ? 2 : packet.length > 1 ? packet[1] & 0x3f : 0;
  return (frames * frameUs * 48) / 1000;
}

interface WebmOpus {
  head: Uint8Array;
  packets: Uint8Array[];
}

/** The Opus header and packets of the first Opus track of a WebM file, or null if it has none. */
export function readWebmOpus(b: Uint8Array): WebmOpus | null {
  const tracks: { number: number; codec: string; priv?: Uint8Array; channels: number }[] = [];
  const blocks: { track: number; data: Uint8Array }[] = [];
  let p = 0;
  while (p < b.length) {
    const id = vint(b, p, true);
    if (!id) break;
    const size = vint(b, p + id[1], false);
    if (!size) break;
    const start = p + id[1] + size[1];
    if (MASTERS.has(id[0])) {
      if (id[0] === ID.TrackEntry) tracks.push({ number: 0, codec: '', channels: 1 });
      p = start; // read the children in place
      continue;
    }
    if (size[0] < 0) return null; // only containers may have an unknown size
    const end = start + size[0];
    if (end > b.length) break; // a cut-off last element: keep what came before it
    const data = b.subarray(start, end);
    const track = tracks[tracks.length - 1];
    switch (id[0]) {
      case ID.TrackNumber: if (track) track.number = readUint(data); break;
      case ID.CodecID: if (track) track.codec = new TextDecoder().decode(data); break;
      case ID.CodecPrivate: if (track) track.priv = data; break;
      case ID.Channels: if (track) track.channels = readUint(data); break;
      case ID.SimpleBlock:
      case ID.Block: {
        const tn = vint(data, 0, false);
        if (!tn) break;
        const flags = data[tn[1] + 2];
        if ((flags >> 1) & 3) return null; // laced frames: never written for Opus by browsers
        blocks.push({ track: tn[0], data: data.subarray(tn[1] + 3) });
        break;
      }
    }
    p = end;
  }
  const opus = tracks.find((t) => t.codec === 'A_OPUS');
  if (!opus) return null;
  const head = opus.priv && opus.priv.length >= 19 ? opus.priv : defaultOpusHead(opus.channels);
  const packets = blocks.filter((x) => x.track === opus.number && x.data.length > 0).map((x) => x.data);
  return packets.length ? { head, packets } : null;
}

function readUint(d: Uint8Array): number {
  let v = 0;
  for (const x of d) v = v * 256 + x;
  return v;
}

function defaultOpusHead(channels: number): Uint8Array {
  const h = new Uint8Array(19);
  h.set(new TextEncoder().encode('OpusHead'));
  const dv = new DataView(h.buffer);
  h[8] = 1;
  h[9] = Math.min(2, Math.max(1, channels));
  dv.setUint16(10, 312, true);
  dv.setUint32(12, 48_000, true);
  return h;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

export function oggCrc(b: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < b.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ b[i]) & 0xff]) >>> 0;
  return crc;
}

function oggPage(packets: Uint8Array[], granule: number, serial: number, seq: number, flags: number): Uint8Array {
  const lacing: number[] = [];
  let bodyLength = 0;
  for (const pk of packets) {
    let n = pk.length;
    while (n >= 255) { lacing.push(255); n -= 255; }
    lacing.push(n);
    bodyLength += pk.length;
  }
  const page = new Uint8Array(27 + lacing.length + bodyLength);
  const dv = new DataView(page.buffer);
  page.set(OGG_MAGIC, 0);
  page[4] = 0;
  page[5] = flags;
  dv.setBigUint64(6, BigInt(granule), true);
  dv.setUint32(14, serial, true);
  dv.setUint32(18, seq, true);
  page[26] = lacing.length;
  page.set(lacing, 27);
  let o = 27 + lacing.length;
  for (const pk of packets) { page.set(pk, o); o += pk.length; }
  dv.setUint32(22, oggCrc(page), true);
  return page;
}

const segmentsOf = (pk: Uint8Array) => Math.floor(pk.length / 255) + 1;

/** Ogg Opus file from an Opus header and packets; seconds is the played length (pre-skip removed). */
export function writeOggOpus(head: Uint8Array, packets: Uint8Array[]): { data: Uint8Array; seconds: number } {
  const serial = (Math.random() * 0xffffffff) >>> 0;
  const vendor = new TextEncoder().encode('vasya');
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(new TextEncoder().encode('OpusTags'));
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  const pages: Uint8Array[] = [oggPage([head], 0, serial, 0, 0x02), oggPage([tags], 0, serial, 1, 0)];
  let granule = 0;
  let group: Uint8Array[] = [];
  let segments = 0;
  let bytes = 0;
  const flush = (last: boolean) => {
    pages.push(oggPage(group, granule, serial, pages.length, last ? 0x04 : 0));
    group = [];
    segments = 0;
    bytes = 0;
  };
  packets.forEach((pk, i) => {
    if (group.length && (segments + segmentsOf(pk) > 255 || bytes + pk.length > 4096)) flush(false);
    group.push(pk);
    segments += segmentsOf(pk);
    bytes += pk.length;
    granule += opusPacketSamples(pk);
    if (i === packets.length - 1) flush(true);
  });
  const preSkip = new DataView(head.buffer, head.byteOffset, head.byteLength).getUint16(10, true);
  const data = new Uint8Array(pages.reduce((n, pg) => n + pg.length, 0));
  let o = 0;
  for (const pg of pages) { data.set(pg, o); o += pg.length; }
  return { data, seconds: Math.max(0, granule - preSkip) / 48_000 };
}

/** Played length of an Ogg Opus file from its last granule position, or null if it is not one. */
export function oggOpusSeconds(b: Uint8Array): number | null {
  if (!isOgg(b)) return null;
  let preSkip = 0;
  let last = -1;
  let p = 0;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (p + 27 <= b.length && startsWith(b.subarray(p), OGG_MAGIC)) {
    const nseg = b[p + 26];
    let body = 0;
    for (let i = 0; i < nseg; i++) body += b[p + 27 + i];
    const dataAt = p + 27 + nseg;
    if (p === 0 && startsWith(b.subarray(dataAt), [0x4f, 0x70, 0x75, 0x73])) preSkip = dv.getUint16(dataAt + 10, true);
    const granule = dv.getBigInt64(p + 6, true);
    if (granule >= 0n) last = Number(granule);
    p = dataAt + body;
  }
  return last < 0 ? null : Math.max(0, last - preSkip) / 48_000;
}

export interface VoiceNote {
  file: File;
  /** Whole seconds, at least 1. */
  seconds: number;
  /** False when the browser recorded something other than Opus (Safari: AAC): it goes as a plain audio file. */
  voice: boolean;
}

/** Turn a MediaRecorder blob into a file the messengers accept as a voice note. */
export async function toVoiceNote(blob: Blob, measuredSeconds: number): Promise<VoiceNote> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const stamp = Date.now();
  const whole = (s: number | null) => Math.max(1, Math.round(s && Number.isFinite(s) ? s : measuredSeconds));
  if (isOgg(bytes)) {
    return { file: new File([bytes], 'voice_' + stamp + '.ogg', { type: 'audio/ogg' }), seconds: whole(oggOpusSeconds(bytes)), voice: true };
  }
  if (isWebm(bytes)) {
    const opus = readWebmOpus(bytes);
    if (opus) {
      const ogg = writeOggOpus(opus.head, opus.packets);
      return { file: new File([ogg.data], 'voice_' + stamp + '.ogg', { type: 'audio/ogg' }), seconds: whole(ogg.seconds), voice: true };
    }
  }
  const type = (blob.type || 'audio/mp4').split(';')[0];
  const ext = type.includes('mp4') || type.includes('aac') ? 'm4a' : type.includes('webm') ? 'webm' : type.includes('mpeg') ? 'mp3' : 'bin';
  return { file: new File([bytes], 'audio_' + stamp + '.' + ext, { type }), seconds: whole(null), voice: false };
}
