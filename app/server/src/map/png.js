// PNG 풀기 · 쓰기 — 의존성 없이 (zlib 만). 8비트 · 비인터레이스 · 회색 / RGB / 팔레트 / 회색+알파 / RGBA.
//   문제지 「접근로」 탭 (map/avenues.js) 이 aetem 의 통합장애물도 (Ob 층) · 은폐 (C 층) · 표고 (dem) 그림을 칸마다 읽고, 지도 밑그림 (통행불가 · 제한 2색) 을 쓴다.
//   (사용자 2026-12-03 「접근로는 저거로는 안될텐데」 「접근로의 개념을 봤을 땐 저거는 잘못 나온거 같음」 — 접근로는 최소 비용 선이 아니라 장애물 분석에서 나온 기동로의 묶음이다)
import zlib from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CH = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** @returns {{width:number,height:number,colorType:number,channels:number,data:Uint8Array(RGBA)}} */
export function decodePng(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error('PNG 아님');
  let p = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0, plte = null, trns = null; const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p); const type = buf.toString('latin1', p + 4, p + 8); const d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    else if (type === 'PLTE') plte = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (bd !== 8 || il !== 0 || !(ct in CH)) throw new Error(`지원하지 않는 PNG (bitDepth ${bd}, colorType ${ct}, interlace ${il})`);
  const ch = CH[ct], stride = w * ch;
  const raw = zlib.inflateSync(idat.length === 1 ? idat[0] : Buffer.concat(idat));
  if (raw.length < (stride + 1) * h) throw new Error('PNG 자료가 모자람');
  const out = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const s = y * (stride + 1) + 1; const o = y * stride; const up = o - stride;
    switch (f) {
      case 0: for (let i = 0; i < stride; i++) out[o + i] = raw[s + i]; break;
      case 1: for (let i = 0; i < stride; i++) out[o + i] = (raw[s + i] + (i >= ch ? out[o + i - ch] : 0)) & 255; break;
      case 2: for (let i = 0; i < stride; i++) out[o + i] = (raw[s + i] + (y ? out[up + i] : 0)) & 255; break;
      case 3: for (let i = 0; i < stride; i++) out[o + i] = (raw[s + i] + (((i >= ch ? out[o + i - ch] : 0) + (y ? out[up + i] : 0)) >> 1)) & 255; break;
      case 4: for (let i = 0; i < stride; i++) {
        const a = i >= ch ? out[o + i - ch] : 0, b = y ? out[up + i] : 0, c = (i >= ch && y) ? out[up + i - ch] : 0;
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        out[o + i] = (raw[s + i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      } break;
      default: throw new Error('PNG 필터 ' + f);
    }
  }
  if (ct === 6) return { width: w, height: h, colorType: ct, channels: 4, data: out };
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0, n = w * h; i < n; i++) {
    let r, g, b, a = 255;
    if (ct === 2) { r = out[i * 3]; g = out[i * 3 + 1]; b = out[i * 3 + 2]; }
    else if (ct === 0) { r = g = b = out[i]; }
    else if (ct === 4) { r = g = b = out[i * 2]; a = out[i * 2 + 1]; }
    else { const k = out[i]; r = plte[k * 3]; g = plte[k * 3 + 1]; b = plte[k * 3 + 2]; a = trns && k < trns.length ? trns[k] : 255; }
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
  }
  return { width: w, height: h, colorType: ct, channels: ch, data: rgba };
}

let CRC = null;
function crc32(b) { if (!CRC) { CRC = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; } } let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, d) { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(type, 4, 'latin1'); Buffer.from(d).copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + d.length)), 8 + d.length); return o; }
/** RGBA (Uint8Array) → PNG Buffer */
export function encodePng(w, h, rgba) {
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  return Buffer.concat([SIG, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
