import { RX } from "../regex";
import type { Letra } from "../../types";

export function extraiGabarito(texto: string): Map<number, Letra | "ANULADA"> {
  const m = new Map<number, Letra | "ANULADA">();
  if (!texto) return m;
  const limpo = texto.replace(/<[^>]+>/g, " ").replace(/\|/g, " ");
  for (const g of limpo.matchAll(RX.parGab)) {
    const n = +(g[1] ?? 0);
    const v = (g[2] ?? "").toUpperCase();
    if (m.has(n)) continue;
    m.set(n, /^[A-E]$/.test(v) ? (v as Letra) : "ANULADA");
  }
  return m;
}
