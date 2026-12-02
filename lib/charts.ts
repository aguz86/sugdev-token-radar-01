// Figures for the dossier, rendered from the board by the program
// itself: a bar chart of the top ten, the fitted size curve over the
// priced peers, and the token odds by business line. No screenshot tool
// is involved: the program draws these from the numbers it computed, so
// they can never go stale. Node standard library only (zlib for the
// PNG data); the text is a small 5x7 bitmap font drawn pixel by pixel.

import { deflateSync } from "node:zlib";

// ------------------------------------------------------------------ PNG

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcBytes = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) crcBytes[i] = type.charCodeAt(i);
  crcBytes.set(data, 4);
  view.setUint32(8 + data.length, crc32(crcBytes));
  return out;
}

export function encodePng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = new Uint8Array(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(idat)), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ------------------------------------------------------------------ font

// A 5x7 bitmap font: each glyph is seven rows, each row five bits with
// the leftmost column in bit 4. Only the characters the figures need.
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "%": [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13],
  "+": [0, 0x04, 0x04, 0x0e, 0x04, 0x04, 0],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  _: [0, 0, 0, 0, 0, 0, 0x1f],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
};

export function cleanLabel(s: string): string {
  return s
    .toUpperCase()
    .split("")
    .map((ch) => (FONT[ch] ? ch : " "))
    .join("");
}

export function textWidth(s: string, scale: number): number {
  return cleanLabel(s).length * 6 * scale;
}

// ------------------------------------------------------------------ canvas

export type RGB = [number, number, number];

export const PAPER: RGB = [251, 248, 241];
export const INK: RGB = [28, 25, 23];
export const MUTED: RGB = [120, 113, 108];
export const GRID: RGB = [231, 229, 228];
export const BLUE: RGB = [29, 78, 216];
export const BLUE_SOFT: RGB = [147, 197, 253];
export const AMBER: RGB = [180, 83, 9];
export const GREEN: RGB = [21, 128, 61];

export class Canvas {
  width: number;
  height: number;
  pixels: Uint8Array;

  constructor(width: number, height: number, bg: RGB) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height * 3);
    this.fill(bg);
  }

  fill(c: RGB): void {
    for (let i = 0; i < this.pixels.length; i += 3) {
      this.pixels[i] = c[0];
      this.pixels[i + 1] = c[1];
      this.pixels[i + 2] = c[2];
    }
  }

  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 3;
    this.pixels[i] = c[0];
    this.pixels[i + 1] = c[1];
    this.pixels[i + 2] = c[2];
  }

  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
    }
  }

  hline(x0: number, x1: number, y: number, c: RGB): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }

  vline(x: number, y0: number, y1: number, c: RGB): void {
    for (let y = y0; y <= y1; y++) this.set(x, y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  text(s: string, x: number, y: number, c: RGB, scale: number): void {
    const clean = cleanLabel(s);
    let cx = x;
    for (const ch of clean) {
      const glyph = FONT[ch] ?? FONT[" "]!;
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row]!;
        for (let col = 0; col < 5; col++) {
          if ((bits >> (4 - col)) & 1) {
            this.rect(cx + col * scale, y + row * scale, scale, scale, c);
          }
        }
      }
      cx += 6 * scale;
    }
  }

  toPng(): Uint8Array {
    return encodePng(this.width, this.height, this.pixels);
  }
}

// ------------------------------------------------------------------ formatting

export function fmtUsdShort(v: number): string {
  if (v >= 1e9) return "$" + (v / 1e9).toFixed(1) + "B";
  if (v >= 1e6) return "$" + (v / 1e6).toFixed(1) + "M";
  if (v >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
  return "$" + Math.round(v);
}

// ------------------------------------------------------------------ charts

export interface BoardBar {
  name: string;
  value: number;
}

// Horizontal bars for the top ten by implied value.
// Canvas 1440x900: the gate requires a short side of at least 800 px
// (long side at most 1440), so the figure is drawn at gate size.
export function boardChart(rows: BoardBar[], title: string): Uint8Array {
  const W = 1440;
  const H = 900;
  const cv = new Canvas(W, H, PAPER);
  cv.text(title, 58, 42, INK, 5);
  const top = 125;
  const rowH = 70;
  const labelX = 58;
  const barX = 480;
  const barMax = 768;
  const valueX = barX + barMax + 22;
  const max = Math.max(...rows.map((r) => r.value), 1);
  rows.slice(0, 10).forEach((r, i) => {
    const y = top + i * rowH;
    const label = cleanLabel(r.name).slice(0, 22);
    cv.text(`${i + 1}. ${label}`, labelX, y + 13, INK, 3);
    const w = Math.max(2, Math.round((r.value / max) * barMax));
    cv.rect(barX, y, w, 42, i === 0 ? AMBER : BLUE);
    cv.text(fmtUsdShort(r.value), valueX, y + 13, INK, 3);
    cv.hline(barX, barX + barMax, y + 58, GRID);
  });
  cv.text("IMPLIED VALUE = SIZE CURVE X GROWTH X MATURITY X CHAIN X CATEGORY X ODDS", 58, H - 48, MUTED, 2);
  return cv.toPng();
}

export interface CompPoint {
  tvl: number;
  mcap: number;
}

// Log-log scatter of the priced peers with the fitted size curve.
// Canvas 1440x900: the gate requires a short side of at least 800 px
// (long side at most 1440), so the figure is drawn at gate size.
export function sizeCurveChart(
  points: CompPoint[],
  slope: number,
  intercept: number,
  r2: number,
  title: string,
): Uint8Array {
  const W = 1440;
  const H = 900;
  const cv = new Canvas(W, H, PAPER);
  cv.text(title, 58, 42, INK, 5);
  const plotX = 144;
  const plotY = 112;
  const plotW = 1216;
  const plotH = 672;
  const xs = points.map((p) => Math.log(p.tvl));
  const ys = points.map((p) => Math.log(p.mcap));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const padX = (x1 - x0) * 0.08 + 0.1;
  const padY = (y1 - y0) * 0.08 + 0.1;
  const X = (v: number): number => plotX + ((v - (x0 - padX)) / (x1 - x0 + 2 * padX)) * plotW;
  const Y = (v: number): number => plotY + plotH - ((v - (y0 - padY)) / (y1 - y0 + 2 * padY)) * plotH;
  cv.rect(plotX, plotY, plotW, plotH, [255, 255, 255]);
  // Gridlines at whole powers of ten.
  for (let p = Math.ceil(x0 - padX); p <= Math.floor(x1 + padX); p++) {
    const gx = X(p * Math.LN10);
    if (gx >= plotX && gx <= plotX + plotW) {
      cv.vline(Math.round(gx), plotY, plotY + plotH, GRID);
      cv.text(fmtUsdShort(Math.exp(p * Math.LN10)), Math.round(gx) - 38, plotY + plotH + 16, MUTED, 2);
    }
  }
  for (let p = Math.ceil(y0 - padY); p <= Math.floor(y1 + padY); p++) {
    const gy = Y(p * Math.LN10);
    if (gy >= plotY && gy <= plotY + plotH) {
      cv.hline(plotX, plotX + plotW, Math.round(gy), GRID);
      cv.text(fmtUsdShort(Math.exp(p * Math.LN10)), 13, Math.round(gy) - 7, MUTED, 2);
    }
  }
  cv.rect(plotX, plotY, plotW, 2, INK);
  cv.rect(plotX, plotY + plotH, plotW, 2, INK);
  cv.rect(plotX, plotY, 2, plotH, INK);
  cv.rect(plotX + plotW, plotY, 2, plotH, INK);
  for (const pt of points) {
    const px = Math.round(X(Math.log(pt.tvl)));
    const py = Math.round(Y(Math.log(pt.mcap)));
    cv.rect(px - 4, py - 4, 8, 8, BLUE_SOFT);
  }
  const lx0 = x0 - padX;
  const lx1 = x1 + padX;
  cv.line(
    Math.round(X(lx0)),
    Math.round(Y(intercept + slope * lx0)),
    Math.round(X(lx1)),
    Math.round(Y(intercept + slope * lx1)),
    AMBER,
  );
  cv.text(`LOG MCAP = ${intercept.toFixed(2)} + ${slope.toFixed(2)} X LOG TVL   R2 = ${r2.toFixed(2)}`, 58, H - 48, MUTED, 3);
  cv.text("EACH DOT IS ONE PRICED PEER. THE LINE IS THE FITTED SIZE CURVE.", 58, H - 83, MUTED, 2);
  return cv.toPng();
}

export interface OddsBar {
  group: string;
  rate: number;
  n: number;
}

// Token odds by business line, with the overall rate as a reference.
// Canvas 1440x900: the gate requires a short side of at least 800 px
// (long side at most 1440), so the figure is drawn at gate size.
export function oddsChart(bars: OddsBar[], globalRate: number, title: string): Uint8Array {
  const W = 1440;
  const H = 900;
  const cv = new Canvas(W, H, PAPER);
  cv.text(title, 58, 42, INK, 5);
  const plotX = 144;
  const plotY = 128;
  const plotW = 1216;
  const plotH = 608;
  const maxRate = Math.max(0.6, ...bars.map((b) => b.rate));
  const slotW = plotW / bars.length;
  const barW = Math.min(192, slotW * 0.55);
  const Y = (r: number): number => plotY + plotH - (r / maxRate) * plotH;
  for (let g = 0; g <= 4; g++) {
    const gy = Math.round(Y((maxRate * g) / 4));
    cv.hline(plotX, plotX + plotW, gy, GRID);
    cv.text(`${Math.round(((maxRate * g) / 4) * 100)}%`, 58, gy - 7, MUTED, 2);
  }
  cv.rect(plotX, plotY + plotH, plotW, 2, INK);
  bars.forEach((b, i) => {
    const cx = plotX + slotW * i + slotW / 2;
    const top = Y(b.rate);
    cv.rect(Math.round(cx - barW / 2), Math.round(top), barW, Math.round(plotY + plotH - top), BLUE);
    cv.text(`${Math.round(b.rate * 100)}%`, Math.round(cx - 29), Math.round(top) - 35, INK, 3);
    const label = cleanLabel(b.group).slice(0, 12);
    cv.text(label, Math.round(cx - textWidth(label, 2) / 2), plotY + plotH + 19, INK, 2);
    cv.text(`N=${b.n}`, Math.round(cx - 29), plotY + plotH + 48, MUTED, 2);
  });
  const gy = Math.round(Y(globalRate));
  for (let x = plotX; x <= plotX + plotW; x += 16) cv.rect(x, gy, 8, 3, AMBER);
  cv.text(`OVERALL ${Math.round(globalRate * 100)}%`, plotX + plotW - 240, gy - 35, AMBER, 2);
  cv.text("SHARE OF PEER PROTOCOLS THAT RECORD A TOKEN, BY BUSINESS LINE.", 58, H - 48, MUTED, 2);
  return cv.toPng();
}
