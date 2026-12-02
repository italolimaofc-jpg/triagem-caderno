import { calcularStatus } from "./status";
import type { Config, Letra, Questao, QuestaoBruta, Status } from "../types";

export function areaPorTags(tags: string[], cfg: Config): string {
  return tags.map((t) => cfg.dicionarioArea[t.toLowerCase()]).find(Boolean) ?? cfg.areaPadrao;
}

export function montar(brutas: QuestaoBruta[], gab: Map<number, Letra | "ANULADA">, cfg: Config, arquivo: string): Questao[] {
  const vistos = new Map<number, string>();
  let maior = 0;
  const out: Questao[] = [];

  brutas.forEach((b, idx) => {
    const flags: Status[] = [];
    if (b.numero < maior) flags.push("FORA_DE_ORDEM");
    maior = Math.max(maior, b.numero);

    if (vistos.has(b.numero)) {
      if (vistos.get(b.numero) === b.enunciado) return;
      flags.push("NUM_DUPLICADO");
    } else vistos.set(b.numero, b.enunciado);

    const g = b.respostaLocal ?? gab.get(b.numero);
    let resposta: Letra | null = null;
    let invalido = false;
    if (g === "ANULADA") flags.push("ANULADA");
    else if (g) {
      if (g.charCodeAt(0) - 64 > b.alternativas.length) invalido = true;
      else resposta = g;
    }

    const q: Questao = {
      ...b,
      uid: `${arquivo}#${b.numero}#${idx}`,
      arquivo,
      resposta,
      status: flags,
      editada: false,
      area: areaPorTags(b.tags, cfg),
      assunto: b.tags.join(" · ") || "",
      dificuldade: cfg.dificuldadePadrao,
      instituicao: cfg.instituicaoPadrao,
      ano: cfg.anoPadrao,
    };
    q.status = calcularStatus(q, invalido);
    out.push(q);
  });
  return out;
}
