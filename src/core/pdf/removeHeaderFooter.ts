import { RX } from "../regex";
import type { Linha } from "../../types";

export function removeHeaderFooter(lines: Linha[]): Linha[] {
  const pages = new Set(lines.map((l) => l.page)).size;
  if (pages < 3) return lines;

  const range = new Map<number, { min: number; max: number }>();
  for (const l of lines) {
    const r = range.get(l.page) ?? { min: l.y, max: l.y };
    r.min = Math.min(r.min, l.y);
    r.max = Math.max(r.max, l.y);
    range.set(l.page, r);
  }
  const inBand = (l: Linha) => {
    const r = range.get(l.page)!;
    const h = r.max - r.min || 1;
    return l.y >= r.max - 0.08 * h || l.y <= r.min + 0.08 * h;
  };
  const protegida = (l: Linha) => RX.inicioQuestao.test(l.text) || RX.codigoId.test(l.text);
  const key = (t: string) => t.replace(/\d+/g, "#").toLowerCase().trim();

  const count = new Map<string, Set<number>>();
  for (const l of lines) {
    if (!inBand(l) || protegida(l)) continue;
    const k = key(l.text);
    const s = count.get(k) ?? new Set<number>();
    s.add(l.page);
    count.set(k, s);
  }
  const limiar = Math.max(3, Math.ceil(0.4 * pages));
  return lines.filter((l) => protegida(l) || !inBand(l) || (count.get(key(l.text))?.size ?? 0) < limiar);
}
