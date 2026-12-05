import type { Questao } from "../types";

export function numerarLotes(questoes: Questao[]): Map<string, number> {
  const ordem = new Map<string, number>();
  for (const { fonte } of questoes) {
    if (fonte && !ordem.has(fonte.loteId)) ordem.set(fonte.loteId, ordem.size + 1);
  }
  return ordem;
}

export function rotuloFonte(questao: Questao, lotes: Map<string, number>): string | undefined {
  const { fonte } = questao;
  if (!fonte) return;
  return lotes.size > 1
    ? `Lote ${lotes.get(fonte.loteId)} · ${fonte.nomeArquivo}`
    : fonte.nomeArquivo;
}

export const normalizarVersao = (valor: string): string =>
  valor.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");

export function versaoDoLote(q: Questao): string {
  return normalizarVersao(q.fonte?.versao ?? "");
}

export function gabaritoDeOutraVersao(q: Questao): boolean {
  const origem = q.origemGabarito;
  return !!origem && (origem.loteId !== q.fonte?.loteId || origem.versao !== versaoDoLote(q));
}
