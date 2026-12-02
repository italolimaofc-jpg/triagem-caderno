import type { Item, Linha } from "../../types";

const median = (a: number[]) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)] ?? 0;
};

/** Detecta duas colunas por página; a coluna direita é deslocada para baixo (y) para ser lida depois da esquerda. */
export function splitColumns(items: Item[]): Item[] {
  const byPage = new Map<number, Item[]>();
  for (const it of items) {
    const arr = byPage.get(it.page) ?? [];
    arr.push(it);
    byPage.set(it.page, arr);
  }
  const out: Item[] = [];
  for (const [, arr] of [...byPage.entries()].sort((a, b) => a[0] - b[0])) {
    const minX = Math.min(...arr.map((i) => i.x));
    const maxX = Math.max(...arr.map((i) => i.x + i.w));
    const W = maxX - minX;
    if (W <= 0 || arr.length < 20) { out.push(...arr); continue; }
    const BINS = 40;
    const hist = new Array<number>(BINS).fill(0);
    // ocupação horizontal: cada item cobre os bins do seu x até x+w
    for (const it of arr) {
      const a = Math.floor(((it.x - minX) / W) * BINS);
      const b = Math.min(BINS - 1, Math.floor(((it.x + it.w - minX) / W) * BINS));
      for (let k = Math.max(0, a); k <= b; k++) hist[k] = (hist[k] ?? 0) + 1;
    }
    const lo = Math.floor(0.35 * BINS), hi = Math.ceil(0.65 * BINS);
    let vale = -1, valeMin = Infinity;
    for (let k = lo; k <= hi; k++) { const v = hist[k] ?? 0; if (v < valeMin) { valeMin = v; vale = k; } }
    const pico = Math.max(...hist);
    const corte = minX + ((vale + 0.5) / BINS) * W;
    const esq = arr.filter((i) => i.x < corte);
    const dir = arr.filter((i) => i.x >= corte);
    const claro = valeMin <= pico * 0.05;
    if (vale < 0 || !claro || esq.length < 0.25 * arr.length || dir.length < 0.25 * arr.length) {
      out.push(...arr);
      continue;
    }
    const minY = Math.min(...arr.map((i) => i.y));
    const maxY = Math.max(...arr.map((i) => i.y));
    const desloc = maxY - minY + 1000;
    out.push(...esq, ...dir.map((i) => ({ ...i, y: i.y - desloc })));
  }
  return out;
}

export function buildLines(items: Item[]): Linha[] {
  const byPage = new Map<number, Item[]>();
  for (const it of items) {
    const arr = byPage.get(it.page) ?? [];
    arr.push(it);
    byPage.set(it.page, arr);
  }
  const out: Linha[] = [];

  for (const [page, arr] of [...byPage.entries()].sort((a, b) => a[0] - b[0])) {
    const H = median(arr.map((i) => i.h).filter((h) => h > 0)) || 10;
    const sorted = [...arr].sort((a, b) => b.y - a.y || a.x - b.x);

    const rows: Item[][] = [];
    for (const it of sorted) {
      const last = rows[rows.length - 1];
      if (last && last[0] && Math.abs(last[0].y - it.y) <= 0.45 * H) last.push(it);
      else rows.push([it]);
    }

    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      const segs: { text: string; bold: boolean }[] = [];
      let cur: { text: string; bold: boolean } | null = null;
      let prev: Item | null = null;
      for (const it of row) {
        const gap = prev ? it.x - (prev.x + prev.w) : 0;
        if (!cur || gap >= 0.6 * H) {
          cur = { text: it.str, bold: it.bold };
          segs.push(cur);
        } else {
          cur.text += (gap < 0.12 * H ? "" : " ") + it.str;
          cur.bold = cur.bold && it.bold;
        }
        prev = it;
      }
      const first = row[0]!;
      out.push({
        text: segs.map((s) => s.text).join(" "),
        page, y: first.y, x0: first.x,
        bold: segs.every((s) => s.bold),
        segmentos: segs.map((s) => s.text),
        segmentosBold: segs.filter((s) => s.bold).map((s) => s.text),
      });
    }
  }
  return out;
}
