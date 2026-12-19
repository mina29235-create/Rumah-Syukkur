/* ============================================================
 * gif-encoder.js — Encoder GIF animasi ringan (tanpa dependensi).
 * - Kuantisasi palet 8R/8G/4B (256 warna) yang cepat.
 * - LZW GIF89a + loop Netscape (LSB-first bit packing).
 * - frame: [{ data: Uint8ClampedArray RGBA, width, height, delayMs }]
 * ============================================================ */
(function (global) {
  "use strict";

  /* Palet 8x8x4 = 256 warna (resolusi hijau/merah lebih tinggi). */
  function buildPalette() {
    const pal = new Uint8Array(256 * 3);
    let idx = 0;
    for (let r = 0; r < 8; r++) {
      for (let g = 0; g < 8; g++) {
        for (let b = 0; b < 4; b++) {
          pal[idx * 3] = Math.round((r * 255) / 7);
          pal[idx * 3 + 1] = Math.round((g * 255) / 7);
          pal[idx * 3 + 2] = Math.round((b * 255) / 3);
          idx++;
        }
      }
    }
    return pal;
  }

  function indexFrame(data, width, height) {
    const out = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      const rl = Math.min(7, Math.round((r * 7) / 255));
      const gl = Math.min(7, Math.round((g * 7) / 255));
      const bl = Math.min(3, Math.round((b * 3) / 255));
      out[i] = (rl * 8 + gl) * 4 + bl;
    }
    return out;
  }

  /* Bit writer LSB-first. */
  function BitWriter() {
    this.bytes = [];
    this.buf = 0;
    this.cnt = 0;
  }
  BitWriter.prototype.write = function (code, size) {
    this.buf |= code << this.cnt;
    this.cnt += size;
    while (this.cnt >= 8) {
      this.bytes.push(this.buf & 0xFF);
      this.buf >>= 8;
      this.cnt -= 8;
    }
  };
  BitWriter.prototype.finish = function () {
    if (this.cnt > 0) this.bytes.push(this.buf & 0xFF);
    return this.bytes;
  };

  function lzwEncode(indexed, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    const dict = new Map();
    for (let i = 0; i < clearCode; i++) dict.set(String.fromCharCode(i), i);

    const bw = new BitWriter();
    bw.write(clearCode, codeSize);

    let w = String.fromCharCode(indexed[0]);
    for (let i = 1; i < indexed.length; i++) {
      const k = String.fromCharCode(indexed[i]);
      const wk = w + k;
      if (dict.has(wk)) {
        w = wk;
      } else {
        bw.write(dict.get(w), codeSize);
        dict.set(wk, nextCode++);
        if (nextCode === (1 << codeSize) && codeSize < 12) codeSize++;
        if (nextCode >= 4096) {
          bw.write(clearCode, codeSize);
          dict.clear();
          for (let j = 0; j < clearCode; j++) dict.set(String.fromCharCode(j), j);
          nextCode = eoiCode + 1;
          codeSize = minCodeSize + 1;
        }
        w = k;
      }
    }
    bw.write(dict.get(w), codeSize);
    bw.write(eoiCode, codeSize);
    return bw.finish();
  }

  function pushU16(arr, v) {
    arr.push(v & 0xFF, (v >> 8) & 0xFF);
  }
  function pushStr(arr, s) {
    for (let i = 0; i < s.length; i++) arr.push(s.charCodeAt(i));
  }

  function encode(frames, width, height) {
    if (!frames || !frames.length) throw new Error("Tidak ada frame untuk di-encode");
    const palette = buildPalette();
    const out = [];

    pushStr(out, "GIF89a");
    pushU16(out, width);
    pushU16(out, height);
    out.push(0xF7); // GCT flag + 8-bit color resolution + 256 warna
    out.push(0);    // background color index
    out.push(0);    // pixel aspect ratio
    for (let i = 0; i < 256 * 3; i++) out.push(palette[i]);

    // Netscape loop extension (loop tak terbatas)
    out.push(0x21, 0xFF, 0x0B);
    pushStr(out, "NETSCAPE2.0");
    out.push(0x03, 0x01, 0x00, 0x00, 0x00);

    for (let f = 0; f < frames.length; f++) {
      const frame = frames[f];
      const delay = Math.max(2, Math.round((frame.delayMs || 100) / 10));
      // Graphic Control Extension
      out.push(0x21, 0xF9, 0x04, 0x04);
      pushU16(out, delay);
      out.push(0x00, 0x00);
      // Image descriptor
      out.push(0x2C);
      pushU16(out, 0); pushU16(out, 0);
      pushU16(out, frame.width || width); pushU16(out, frame.height || height);
      out.push(0x00);
      // Image data (LZW)
      const indexed = indexFrame(frame.data, frame.width || width, frame.height || height);
      const lzw = lzwEncode(indexed, 8);
      out.push(8); // min code size
      for (let i = 0; i < lzw.length; i += 255) {
        const chunk = lzw.slice(i, i + 255);
        out.push(chunk.length);
        for (let j = 0; j < chunk.length; j++) out.push(chunk[j]);
      }
      out.push(0x00);
    }
    out.push(0x3B); // trailer
    return new Uint8Array(out);
  }

  const GifEncoder = {
    encode: encode,
    buildPalette: buildPalette
  };

  global.GifEncoder = GifEncoder;
})(window);
