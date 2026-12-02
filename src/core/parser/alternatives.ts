import { RX } from "../regex";
import type { Letra, Linha } from "../../types";

type Tipo = "delim" | "solta" | "espaco";
export interface Cand { idx: number; letra: Letra; tipo: Tipo }

const LETRAS: Letra[] = ["A", "B", "C", "D", "E"];

export function candidato(l: Linha, idx: number): Cand | null {
  const t = l.text;
  let m = t.match(RX.altSolta);
  if (m?.[1]) return { idx, letra: m[1] as Letra, tipo: "solta" };
  m = t.match(RX.altDelim);
  if (m?.[1]) return { idx, letra: m[1].toUpperCase() as Letra, tipo: "delim" };
  m = t.match(RX.altEspaco);
  if (m?.[1]) return { idx, letra: m[1] as Letra, tipo: "espaco" };
  return null;
}

/** Acha a maior cadeia sequencial A→B→C... entre as linhas. Desempate: a que começa mais tarde. */
export function acharCadeia(linhas: Linha[]): Cand[] | null {
  const cands = linhas.map((l, i) => candidato(l, i)).filter((c): c is Cand => !!c);
  let melhor: Cand[] | null = null;
  let melhorScore = -1;
  for (const inicio of cands.filter((c) => c.letra === "A")) {
    const cadeia: Cand[] = [inicio];
    for (let k = 1; k < LETRAS.length; k++) {
      const ultimo = cadeia[cadeia.length - 1]!;
      const prox = cands.find((c) => c.idx > ultimo.idx && c.letra === LETRAS[k]);
      if (!prox) break;
      cadeia.push(prox);
    }
    const fortes = cadeia.filter((c) => c.tipo !== "espaco").length;
    const score = cadeia.length * 10 + fortes;
    if (score >= melhorScore) { melhor = cadeia; melhorScore = score; }
  }
  return melhor && melhor.length >= 2 ? melhor : null;
}

export const limpaLetra = (s: string) => s.replace(/^\s*[-*•]?\s*\(?[A-Ea-e]\s*[\)\.\-–:]?\s*/, "").trim();
