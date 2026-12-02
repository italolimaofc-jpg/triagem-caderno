import { readMd } from "./md/readMd";
import { sanitize } from "./sanitize";
import { parseQuestoes } from "./parser/parseQuestoes";
import { extraiGabarito } from "./gabarito/extract";
import { montar } from "./montar";
import type { Config, Linha, Questao } from "../types";

export class SemTextoError extends Error {
  constructor() {
    super("PDF sem texto selecionável. Use um PDF digital (não escaneado).");
    this.name = "SemTextoError";
  }
}

export interface ResultadoArquivo { arquivo: string; questoes: Questao[]; temGabarito: boolean }

/** Processa um texto Markdown já lido (puro, sem dependências de navegador). */
export function processarLinhas(lines: Linha[], cfg: Config, arquivo: string): ResultadoArquivo {
  const limpas = sanitize(lines);
  const { questoes, gabaritoTexto } = parseQuestoes(limpas);
  const gab = extraiGabarito(gabaritoTexto);
  return { arquivo, questoes: montar(questoes, gab, cfg, arquivo), temGabarito: gab.size > 0 };
}

export async function processarArquivo(
  file: File, cfg: Config, onProgress?: (etapa: string, p?: number, total?: number) => void,
): Promise<ResultadoArquivo> {
  let lines: Linha[];
  if (/\.pdf$/i.test(file.name)) {
    onProgress?.("Lendo páginas");
    // pdf.js só no navegador: import dinâmico para não entrar no SSR
    const [{ readPdf }, { buildLines, splitColumns }, { removeHeaderFooter }] = await Promise.all([
      import("./pdf/readPdf"), import("./pdf/buildLines"), import("./pdf/removeHeaderFooter"),
    ]);
    const items = await readPdf(file, (p, t) => onProgress?.("Lendo páginas", p, t));
    if (!items.length) throw new SemTextoError();
    onProgress?.("Reconstruindo linhas");
    lines = removeHeaderFooter(buildLines(splitColumns(items)));
  } else {
    lines = readMd(await file.text());
  }
  onProgress?.("Limpando ruídos");
  const sanit = sanitize(lines);
  onProgress?.("Extraindo questões");
  const { questoes, gabaritoTexto } = parseQuestoes(sanit);
  onProgress?.("Cruzando gabarito");
  const gab = extraiGabarito(gabaritoTexto);
  return { arquivo: file.name, questoes: montar(questoes, gab, cfg, file.name), temGabarito: gab.size > 0 };
}
