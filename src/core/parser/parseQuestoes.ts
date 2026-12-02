import { MARCA_COMENTARIO, RX } from "../regex";
import { acharCadeia, candidato, limpaLetra } from "./alternatives";
import type { Letra, Linha, QuestaoBruta } from "../../types";

export type Estado =
  | "AGUARDANDO_QUESTAO" | "EXTRAINDO_TAGS" | "EXTRAINDO_ENUNCIADO"
  | "EXTRAINDO_ALTERNATIVAS" | "BUSCANDO_GABARITO";

/** Junta textos de linhas tratando hifenização de fim de linha. */
export function juntar(textos: string[]): string {
  let out = "";
  for (const t of textos) {
    if (!t) continue;
    if (!out) { out = t; continue; }
    if (/[a-zà-ú]-$/.test(out) && /^[a-zà-ú]/.test(t)) out = out.slice(0, -1) + t;
    else out += " " + t;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** Índice da primeira linha da seção de gabarito, ou -1. */
export function acharInicioGabarito(lines: Linha[]): number {
  let ultimaQ = -1;
  let nQ = 0;
  lines.forEach((l, i) => { if (RX.inicioQuestao.test(l.text)) { ultimaQ = i; nQ++; } });
  const minPares = Math.max(1, Math.min(3, nQ));
  for (let i = lines.length - 1; i > ultimaQ; i--) {
    if (RX.headerGab.test(lines[i]!.text)) {
      const trecho = lines.slice(i).map((l) => l.text).join(" ");
      if ([...trecho.matchAll(RX.parGab)].length >= minPares) return i;
    }
  }
  return -1;
}

const ehLinhaDeTag = (l: Linha) =>
  l.bold && l.text.length <= 60 && !/[.?!:]$/.test(l.text) && l.text !== MARCA_COMENTARIO && !RX.inicioQuestao.test(l.text);

export function parseQuestoes(lines: Linha[]): { questoes: QuestaoBruta[]; gabaritoTexto: string } {
  let estado: Estado = "AGUARDANDO_QUESTAO";
  const iGab = acharInicioGabarito(lines);
  const fim = iGab >= 0 ? iGab : lines.length;

  const blocos: Linha[][] = [];
  let atual: Linha[] | null = null;
  for (let i = 0; i < fim; i++) {
    const l = lines[i]!;
    if (RX.inicioQuestao.test(l.text)) { atual = [l]; blocos.push(atual); estado = "EXTRAINDO_TAGS"; }
    else if (atual) atual.push(l);
  }

  const questoes = blocos.map(parseBloco);

  estado = "BUSCANDO_GABARITO";
  const gabaritoTexto = iGab >= 0 ? lines.slice(iGab).map((l) => l.text).join("\n") : "";
  void estado;
  return { questoes, gabaritoTexto };
}

function parseBloco(bloco: Linha[]): QuestaoBruta {
  const head = bloco[0]!;
  const m = head.text.match(RX.inicioQuestao)!;
  const numero = +(m[1] ?? 0);

  let tags = head.segmentosBold
    .map((s) => s.replace(/^\s*quest[aã]o\s+\d+\b[\s:.\-–]*/i, "").trim())
    .filter(Boolean);
  if (!tags.length && m[2]?.trim()) tags = [m[2].trim()];
  let i = 1;
  while (i < bloco.length && ehLinhaDeTag(bloco[i]!)) {
    const b = bloco[i]!;
    tags.push(...(b.segmentosBold.length ? b.segmentosBold : [b.text]));
    i++;
  }
  let rest = bloco.slice(i);

  let codigoId: string | undefined;
  let temComentarioProf = bloco.some((l) => l.text === MARCA_COMENTARIO);
  while (rest.length) {
    const u = rest[rest.length - 1]!;
    if (u.text === MARCA_COMENTARIO) { temComentarioProf = true; rest.pop(); continue; }
    const c = u.text.match(RX.codigoId);
    if (c?.[1]) { codigoId = c[1].replace(/\s/g, ""); rest.pop(); continue; }
    break;
  }
  rest = rest.filter((l) => l.text !== MARCA_COMENTARIO && !RX.codigoId.test(l.text));

  let respostaLocal: Letra | undefined;
  rest = rest.filter((l) => {
    const g = l.text.match(RX.gabLocal);
    if (g?.[1]) { respostaLocal = g[1].toUpperCase() as Letra; return false; }
    return true;
  });

  const cadeia = acharCadeia(rest);
  let enunciado: string;
  const alternativas: string[] = [];
  if (!cadeia) {
    // sem cadeia A→B: uma alternativa "A" isolada ainda é separada do enunciado
    const soA = rest.map((l, k) => candidato(l, k)).find((c) => c?.letra === "A" && c.tipo !== "espaco");
    if (soA) {
      enunciado = juntar(rest.slice(0, soA.idx).map((l) => l.text));
      const textos = rest.slice(soA.idx).map((l) => l.text);
      textos[0] = soA.tipo === "solta" ? "" : limpaLetra(textos[0] ?? "");
      const alt = juntar(textos);
      if (alt) alternativas.push(alt);
    } else enunciado = juntar(rest.map((l) => l.text));
  } else {
    enunciado = juntar(rest.slice(0, cadeia[0]!.idx).map((l) => l.text));
    cadeia.forEach((c, k) => {
      const ate = k + 1 < cadeia.length ? cadeia[k + 1]!.idx : rest.length;
      const textos = rest.slice(c.idx, ate).map((l) => l.text);
      textos[0] = c.tipo === "solta" ? "" : limpaLetra(textos[0] ?? "");
      alternativas.push(juntar(textos));
    });
  }

  const q: QuestaoBruta = { numero, tags, enunciado, alternativas, temComentarioProf, paginaIni: head.page };
  if (codigoId) q.codigoId = codigoId;
  if (respostaLocal) q.respostaLocal = respostaLocal;
  return q;
}
