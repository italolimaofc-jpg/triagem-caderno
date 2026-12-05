import { resolverRotulos, type Catalogo } from "./catalogo";
import type { Config, Questao } from "../types";

export type EdicaoLote = Pick<Questao, "area" | "assunto" | "instituicao" | "ano"> &
  Partial<Pick<Questao, "dificuldade" | "tipo">>;

export function valoresPadrao(config: Config): EdicaoLote {
  return {
    area: config.areaPadrao,
    assunto: config.assuntoPadrao,
    instituicao: config.instituicaoPadrao,
    ano: config.anoPadrao,
  };
}

export function prepararEdicaoLote(
  catalogo: Catalogo,
  questoes: Questao[],
  edicao: EdicaoLote,
  sobrescrever: boolean,
  ids?: Set<string>,
) {
  const alteracoes = new Map<string, Partial<Questao>>();
  for (const q of questoes) {
    if (ids && !ids.has(q.id)) continue;
    const patch: Partial<Questao> = {};
    const podeAlterarArea = edicao.area.trim() && (sobrescrever || !q.area.trim());
    const valores = resolverRotulos(catalogo, {
      ...edicao,
      area: podeAlterarArea ? edicao.area : q.area,
    });
    for (const campo of ["area", "assunto", "instituicao"] as const) {
      const valor = valores[campo].trim();
      if (campo === "area" && !podeAlterarArea) continue;
      if (valor && valor !== q[campo] && (sobrescrever || !q[campo].trim())) patch[campo] = valor;
    }
    if (edicao.ano !== null && edicao.ano !== q.ano && (sobrescrever || q.ano === null))
      patch.ano = edicao.ano;
    if (edicao.dificuldade && edicao.dificuldade !== q.dificuldade)
      patch.dificuldade = edicao.dificuldade;
    if (edicao.tipo && edicao.tipo !== q.tipo) {
      patch.tipo = edicao.tipo;
      patch.resposta = "";
      if (edicao.tipo === "certo_errado" || edicao.tipo === "discursiva") patch.alternativas = [];
    }
    if (Object.keys(patch).length) alteracoes.set(q.id, patch);
  }
  return alteracoes;
}
