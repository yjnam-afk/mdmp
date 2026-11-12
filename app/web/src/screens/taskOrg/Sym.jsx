import { useEffect, useRef } from 'react';
import { drawMilitarySymbol } from '@geo/lib/editor/symbols';

// 부호 그림 (aetem OrbatTree Sym · OrderDoc OSym — the symbol set loads on first use, so retry a few times)
// 부호는 모두 같은 크기 (틀 0.7 × 칸) — 칸 밖으로 나가는 것 (대대본부: 제대 ‖ 표시 + 지휘소 깃대) 은 줄이지 않고 칸을 그만큼 키운다
// (교관 2026-10-29 「대대본부 단대부호는 왜 쪼마낳게 나오는데」)
export function Sym({ sidc, size = 32 }) {
  const ref = useRef(null);
  useEffect(() => {
    let t = 0, tries = 0;
    const draw = () => {
      const c = ref.current; if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const S = size * 3, off = document.createElement('canvas'); off.width = S * dpr; off.height = S * dpr;
      const octx = off.getContext('2d'); octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let ok = false;
      try { ok = drawMilitarySymbol(octx, S / 2, S / 2, size * 0.7, 'blue', sidc, 'normal', false); } catch { ok = false; }
      if (ok === false && tries++ < 10) { t = setTimeout(draw, 300); return; }
      const W = off.width, H = off.height, d = octx.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const cx = W / 2, cy = H / 2, pad = 2 * dpr;
      // the cell: at least size × size, grown to hold whatever reaches past it (kept centred on the symbol frame)
      const rx = x1 < 0 ? 0 : Math.max(cx - x0, x1 + 1 - cx) + pad, ry = x1 < 0 ? 0 : Math.max(cy - y0, y1 + 1 - cy) + pad;
      const cw = Math.max(size * dpr, Math.ceil(rx * 2)), ch = Math.max(size * dpr, Math.ceil(ry * 2));
      c.width = cw; c.height = ch; c.style.width = (cw / dpr) + 'px'; c.style.height = (ch / dpr) + 'px';
      const ctx = c.getContext('2d'); ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(off, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, cw, ch);
    };
    draw();
    return () => clearTimeout(t);
  }, [sidc, size]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: size, height: size, flex: 'none' }} />;
}
