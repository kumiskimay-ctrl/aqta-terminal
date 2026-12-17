/** Alat gambar Supercharts: disimpan sebagai (waktu UNIX, harga) supaya tetap menempel saat chart digeser/di-zoom. */

export type Tool =
  | "cursor"
  | "trend"
  | "ray"
  | "extended"
  | "hline"
  | "hray"
  | "vline"
  | "rect"
  | "channel"
  | "fib"
  | "long"
  | "short"
  | "brush"
  | "text"
  | "measure"
  | "zoom"
  | "eraser";

export interface Pt {
  t: number;
  p: number;
}
export interface Drawing {
  id: string;
  kind: Exclude<Tool, "cursor" | "zoom" | "eraser">;
  pts: Pt[];
  color: string;
  text?: string;
}

/** Jumlah klik untuk menyelesaikan gambar (0 = seret bebas). */
export const CLICKS: Record<Drawing["kind"], number> = {
  trend: 2,
  ray: 2,
  extended: 2,
  hline: 1,
  hray: 1,
  vline: 1,
  rect: 2,
  channel: 3,
  fib: 2,
  long: 2,
  short: 2,
  brush: 0,
  text: 1,
  measure: 2,
};

export const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
const FIB_COLORS = ["#9aa7a1", "#ff5d73", "#ffab2e", "#2fe08a", "#38d4f5", "#a78bfa", "#9aa7a1", "#ff6a3d"];

export interface Mapper {
  x: (t: number) => number | null;
  y: (p: number) => number | null;
  /** Lebar area plot (tanpa sumbu harga) dan tinggi pane utama */
  w: number;
  h: number;
  fmt: (p: number) => string;
  /** Jumlah bar di antara dua waktu */
  bars: (a: number, b: number) => number;
  dur: (a: number, b: number) => string;
}

type XY = { x: number; y: number };

function proj(m: Mapper, pt: Pt): XY | null {
  const x = m.x(pt.t);
  const y = m.y(pt.p);
  return x == null || y == null ? null : { x, y };
}

/** Perpanjang garis a→b sampai tepi area plot. */
function extend(a: XY, b: XY, m: Mapper): XY {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) < 1e-6) return { x: b.x, y: dy > 0 ? m.h : 0 };
  const tx = dx > 0 ? (m.w - a.x) / dx : -a.x / dx;
  return { x: a.x + dx * tx, y: a.y + dy * tx };
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, bg = "rgba(12,16,22,0.88)") {
  ctx.font = "11px ui-monospace, Menlo, Consolas, monospace";
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y - 9, w, 18, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x + 5, y + 4);
  return w;
}

function line(ctx: CanvasRenderingContext2D, a: XY, b: XY) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function handle(ctx: CanvasRenderingContext2D, p: XY, color: string) {
  ctx.fillStyle = "#0b0e11";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function drawAll(ctx: CanvasRenderingContext2D, list: Drawing[], m: Mapper, hover?: string | null) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, m.w, m.h);
  ctx.clip();
  for (const d of list) drawOne(ctx, d, m, d.id === hover);
  ctx.restore();
}

export function drawOne(ctx: CanvasRenderingContext2D, d: Drawing, m: Mapper, hot = false) {
  const xy = d.pts.map((p) => proj(m, p));
  const c = d.color;
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  ctx.lineWidth = hot ? 2.5 : 1.5;
  ctx.setLineDash([]);
  const [a, b, c3] = xy;
  switch (d.kind) {
    case "trend":
    case "ray":
    case "extended": {
      if (!a) return;
      const bb = b ?? a;
      const from = d.kind === "extended" ? extend(bb, a, m) : a;
      const to = d.kind === "trend" ? bb : extend(a, bb, m);
      line(ctx, from, to);
      if (hot || !b) [a, bb].forEach((p) => handle(ctx, p, c));
      return;
    }
    case "hline":
    case "hray": {
      if (!a) return;
      line(ctx, { x: d.kind === "hline" ? 0 : a.x, y: a.y }, { x: m.w, y: a.y });
      label(ctx, m.fmt(d.pts[0].p), m.w - ctx.measureText(m.fmt(d.pts[0].p)).width - 22, a.y, c);
      return;
    }
    case "vline": {
      const x = m.x(d.pts[0].t);
      if (x == null) return;
      line(ctx, { x, y: 0 }, { x, y: m.h });
      return;
    }
    case "rect": {
      if (!a) return;
      const bb = b ?? a;
      ctx.globalAlpha = 0.14;
      ctx.fillRect(a.x, a.y, bb.x - a.x, bb.y - a.y);
      ctx.globalAlpha = 1;
      ctx.strokeRect(a.x, a.y, bb.x - a.x, bb.y - a.y);
      return;
    }
    case "channel": {
      if (!a) return;
      const bb = b ?? a;
      line(ctx, a, bb);
      if (c3) {
        const off = c3.y - (a.y + ((bb.y - a.y) * (c3.x - a.x)) / (bb.x - a.x || 1));
        const a2 = { x: a.x, y: a.y + off };
        const b2 = { x: bb.x, y: bb.y + off };
        line(ctx, a2, b2);
        ctx.globalAlpha = 0.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(bb.x, bb.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.setLineDash([4, 4]);
        line(ctx, { x: a.x, y: a.y + off / 2 }, { x: bb.x, y: bb.y + off / 2 });
        ctx.setLineDash([]);
      }
      return;
    }
    case "fib": {
      if (!a) return;
      const bb = b ?? a;
      const p0 = d.pts[0].p;
      const p1 = (d.pts[1] ?? d.pts[0]).p;
      const x0 = Math.min(a.x, bb.x);
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = "rgba(139,150,168,0.6)";
      line(ctx, a, bb);
      ctx.setLineDash([]);
      FIB.forEach((f, i) => {
        const price = p1 + (p0 - p1) * f;
        const y = m.y(price);
        if (y == null) return;
        ctx.strokeStyle = FIB_COLORS[i];
        ctx.lineWidth = 1;
        line(ctx, { x: x0, y }, { x: m.w, y });
        if (i < FIB.length - 1) {
          const yn = m.y(p1 + (p0 - p1) * FIB[i + 1]);
          if (yn != null) {
            ctx.fillStyle = FIB_COLORS[i];
            ctx.globalAlpha = 0.06;
            ctx.fillRect(x0, y, m.w - x0, yn - y);
            ctx.globalAlpha = 1;
          }
        }
        ctx.fillStyle = FIB_COLORS[i];
        ctx.font = "10.5px ui-monospace, Menlo, Consolas, monospace";
        ctx.fillText(`${f} (${m.fmt(price)})`, x0 + 4, y - 3);
      });
      return;
    }
    case "long":
    case "short": {
      if (!a) return;
      const bb = b ?? a;
      const entry = d.pts[0].p;
      const target = (d.pts[1] ?? d.pts[0]).p;
      const stop = entry - (target - entry) / 2; // risk:reward 1:2
      const ys = m.y(stop);
      if (ys == null) return;
      const x1 = Math.max(bb.x, a.x + 40);
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = "#2fe08a";
      ctx.fillRect(a.x, a.y, x1 - a.x, bb.y - a.y);
      ctx.fillStyle = "#ff5d73";
      ctx.fillRect(a.x, a.y, x1 - a.x, ys - a.y);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#9aa7a1";
      ctx.lineWidth = 1;
      line(ctx, a, { x: x1, y: a.y });
      const tp = ((target - entry) / entry) * 100;
      const sl = ((stop - entry) / entry) * 100;
      label(ctx, `Target ${m.fmt(target)} (${tp >= 0 ? "+" : ""}${tp.toFixed(2)}%)`, a.x + 4, bb.y + (bb.y < a.y ? 12 : -12), "#2fe08a");
      label(ctx, `Stop ${m.fmt(stop)} (${sl >= 0 ? "+" : ""}${sl.toFixed(2)}%) · R:R 2`, a.x + 4, ys + (ys < a.y ? 12 : -12), "#ff5d73");
      return;
    }
    case "brush": {
      const pts = xy.filter(Boolean) as XY[];
      if (pts.length < 2) return;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.lineWidth = hot ? 3 : 2;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      return;
    }
    case "text": {
      if (!a || !d.text) return;
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.fillStyle = c;
      ctx.fillText(d.text, a.x, a.y);
      if (hot) {
        const w = ctx.measureText(d.text).width;
        ctx.strokeRect(a.x - 3, a.y - 15, w + 6, 20);
      }
      return;
    }
    case "measure": {
      if (!a) return;
      const bb = b ?? a;
      const p0 = d.pts[0].p;
      const p1 = (d.pts[1] ?? d.pts[0]).p;
      const up = p1 >= p0;
      const col = up ? "#2fe08a" : "#ff5d73";
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = col;
      ctx.fillRect(a.x, a.y, bb.x - a.x, bb.y - a.y);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      line(ctx, { x: (a.x + bb.x) / 2, y: a.y }, { x: (a.x + bb.x) / 2, y: bb.y });
      line(ctx, { x: a.x, y: (a.y + bb.y) / 2 }, { x: bb.x, y: (a.y + bb.y) / 2 });
      const t0 = d.pts[0].t;
      const t1 = (d.pts[1] ?? d.pts[0]).t;
      const ch = ((p1 - p0) / p0) * 100;
      const txt = `${up ? "+" : ""}${m.fmt(p1 - p0)} (${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%) · ${m.bars(t0, t1)} bar, ${m.dur(t0, t1)}`;
      ctx.font = "11px ui-monospace, Menlo, Consolas, monospace";
      const w = ctx.measureText(txt).width + 10;
      label(ctx, txt, (a.x + bb.x) / 2 - w / 2, bb.y + (up ? -16 : 16), "#fff", col);
      return;
    }
  }
}

/** Jarak titik ke gambar (px) untuk penghapus & sorot. */
export function hitTest(d: Drawing, m: Mapper, x: number, y: number): number {
  const xy = d.pts.map((p) => proj(m, p)).filter(Boolean) as XY[];
  const seg = (a: XY, b: XY) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l));
    return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
  };
  const inBox = (a: XY, b: XY) => x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x) && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y);
  if (!xy.length) return Infinity;
  const [a, b] = xy;
  switch (d.kind) {
    case "hline":
      return Math.abs(y - a.y);
    case "hray":
      return x >= a.x - 4 ? Math.abs(y - a.y) : Infinity;
    case "vline":
      return Math.abs(x - a.x);
    case "ray":
      return b ? seg(a, extend(a, b, m)) : Infinity;
    case "extended":
      return b ? seg(extend(b, a, m), extend(a, b, m)) : Infinity;
    case "rect":
    case "measure":
    case "fib":
    case "long":
    case "short":
      return b && inBox(a, b) ? 0 : b ? Math.min(seg(a, { x: b.x, y: a.y }), seg(a, { x: a.x, y: b.y })) : Infinity;
    case "text":
      return Math.hypot(x - a.x - 20, y - a.y + 6) < 24 ? 0 : Infinity;
    default: {
      let best = Infinity;
      for (let i = 1; i < xy.length; i++) best = Math.min(best, seg(xy[i - 1], xy[i]));
      return best;
    }
  }
}
