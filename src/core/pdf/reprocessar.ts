import { z } from "zod";
import { construirLinhas, linhasDeTexto } from "./buildLines";
import { MIN_CARACTERES_POR_PAGINA } from "./readPdf";
import { MARCADOR_DIVISOR } from "../divisores";
import { parseQuestoes } from "../parser/parseQuestoes";
import { montarQuestoes } from "../montar";
import { recalcularAvisos } from "../status";
import type { Config, Linha, LotePdf, PaginaLida, Questao } from "../../types";

const numeroPagina = z.number().int().positive();
const ponto = z.object({
  str: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  pagina: numeroPagina,
});
const dadosSchema = z.object({
  ocr: z.array(
    z.object({
      numero: numeroPagina,
      largura: z.number().positive(),
      altura: z.number().positive(),
      itens: z.array(ponto),
    }),
  ),
  markdown: z.array(z.object({ numero: numeroPagina, texto: z.string() })),
});

export type DadosPdf = z.infer<typeof dadosSchema>;
export type PaginaMarkdown = DadosPdf["markdown"][number];

export function lerDadosPdf(texto: string): DadosPdf {
  return dadosSchema.parse(JSON.parse(texto));
}

export const dadosIniciais = (): DadosPdf => ({ ocr: [], markdown: [] });

export function selecionarPaginas(entrada: string, total: number): number[] {
  if (!entrada.trim()) return [];
  const paginas = new Set<number>();
  for (const trecho of entrada.trim().split(/[,;\s]+/)) {
    const intervalo = /^(\d+)(?:-(\d+))?$/.exec(trecho);
    if (!intervalo) throw new Error("Use páginas ou intervalos, como 2, 4-6.");
    const inicio = Number(intervalo[1]);
    const fim = Number(intervalo[2] ?? intervalo[1]);
    if (inicio < 1 || fim < inicio || fim > total)
      throw new Error("A seleção contém páginas fora do PDF.");
    for (let numero = inicio; numero <= fim; numero++) paginas.add(numero);
  }
  return [...paginas].sort((a, b) => a - b);
}

export function substituirPaginas<T extends { numero: number }>(anteriores: T[], novas: T[]) {
  const mapa = new Map(anteriores.map((pagina) => [pagina.numero, pagina]));
  for (const pagina of novas) mapa.set(pagina.numero, pagina);
  return [...mapa.values()].sort((a, b) => a.numero - b.numero);
}

export function mesclarPaginas(nativas: PaginaLida[], reconhecidas: PaginaLida[]): PaginaLida[] {
  const porNumero = new Map(
    reconhecidas.filter((pagina) => pagina.itens.length).map((p) => [p.numero, p]),
  );
  return [...nativas]
    .sort((a, b) => a.numero - b.numero)
    .map((pagina) => porNumero.get(pagina.numero) ?? pagina);
}

export function paginasSuspeitas(paginas: PaginaLida[], markdown: PaginaMarkdown[]): number[] {
  const organizadas = new Map(markdown.map((pagina) => [pagina.numero, pagina.texto]));
  return paginas
    .filter((pagina) => {
      const texto = organizadas.get(pagina.numero) ?? pagina.itens.map((item) => item.str).join("");
      const legivel = texto
        .replace(/^\s*(?:gabarito|resposta)\s*:\s*\[?sem gabarito\]?\s*$/gim, "")
        .replace(/\[ileg[ií]vel\]|\s/gi, "");
      return legivel.length < MIN_CARACTERES_POR_PAGINA;
    })
    .map((pagina) => pagina.numero);
}

export function textoDasPaginas(linhas: Linha[], numeros: number[]): string {
  const textos = new Map(numeros.map((numero) => [numero, [] as string[]]));
  for (const linha of linhas) {
    if (linha.texto !== MARCADOR_DIVISOR) textos.get(linha.pagina)?.push(linha.texto);
  }
  return numeros
    .map((numero) => formatarPagina(numero, textos.get(numero)?.join("\n") || "[ILEGÍVEL]"))
    .join("\n\n");
}

function formatarPagina(numero: number, texto: string): string {
  return `<!-- página ${numero} -->\n${texto}`;
}

export function lerMarkdownPorPagina(
  conteudo: string,
  selecionadas: number[],
  linhasFonte: Linha[],
): PaginaMarkdown[] {
  const texto = conteudo
    .trim()
    .replace(/^```(?:markdown|md)?\s*\r?\n/i, "")
    .replace(/\r?\n```$/, "");
  const cabecalhos = [...texto.matchAll(/^\s*<!--\s*p[áa]gina\s+(\d+)\s*-->[^\S\r\n]*$/gim)];
  if (!cabecalhos.length || texto.slice(0, cabecalhos[0].index).trim()) {
    throw new Error("Use o cabeçalho <!-- página N --> antes de cada trecho.");
  }
  const paginas = cabecalhos.map((cabecalho, i) => ({
    numero: Number(cabecalho[1]),
    texto: texto.slice(cabecalho.index + cabecalho[0].length, cabecalhos[i + 1]?.index).trim(),
  }));
  if (
    paginas.length !== selecionadas.length ||
    paginas.some((p, i) => p.numero !== selecionadas[i] || !p.texto)
  ) {
    throw new Error("Mantenha cada página selecionada uma única vez, na ordem do PDF.");
  }

  for (const pagina of paginas) {
    const fonte = palavras(
      linhasFonte
        .filter((l) => l.pagina === pagina.numero)
        .map((l) => l.texto)
        .join("\n"),
    );
    const novas = palavras(pagina.texto);
    let posicao = 0;
    for (const palavra of novas) {
      const proxima = fonte.indexOf(palavra, posicao);
      if (proxima === -1)
        throw new Error(
          `O Markdown da página ${pagina.numero} acrescenta texto ou altera a ordem da fonte. Confira o trecho.`,
        );
      posicao = proxima + 1;
    }
  }
  return paginas;
}

function palavras(texto: string): string[] {
  return linhasDeTexto(texto).flatMap(
    ({ texto }) =>
      texto
        .normalize("NFC")
        .toLowerCase()
        .replace(/\[ileg[ií]vel\]|(?:gabarito|resposta)\s*:\s*\[?sem gabarito\]?/g, "")
        // A formatação pode tornar explícito um número que já existia.
        .replace(/^quest[ãa]o\s+(?=\d)/, "")
        .match(/[\p{L}\p{N}]+/gu) ?? [],
  );
}

export function extrairLotePdf(
  nativas: PaginaLida[],
  dados: DadosPdf,
  lote: LotePdf,
  config: Config,
) {
  const mistas = mesclarPaginas(nativas, dados.ocr);
  const linhas = construirLinhas(mistas);
  const marcadas = new Map(dados.markdown.map((p) => [p.numero, p.texto]));
  const porPagina = new Map<number, Linha[]>();
  for (const linha of linhas) {
    const anteriores = porPagina.get(linha.pagina);
    if (anteriores) anteriores.push(linha);
    else porPagina.set(linha.pagina, [linha]);
  }
  const opcoes = {
    saltoMaximo: config.saltoMaximo,
    numeroInicial: config.numeroInicial,
    aceitarPrimeiroNumero: mistas[0]?.itens.length === 0,
  };
  const fonte = parseQuestoes(linhas, opcoes).questoes;
  const formatadas = marcadas.size
    ? parseQuestoes(
        mistas.flatMap(({ numero }) => {
          const markdown = marcadas.get(numero);
          return markdown === undefined
            ? (porPagina.get(numero) ?? [])
            : linhasDeTexto(markdown).map((linha) => ({ ...linha, pagina: numero }));
        }),
        opcoes,
      ).questoes
    : fonte;

  const porNumero = new Map(fonte.map((q) => [q.numero, q]));
  const nativasPorNumero = new Map(nativas.map((p) => [p.numero, p]));
  const metodos = new Map<number, "pdf" | "ocr" | "markdown">();
  for (const pagina of mistas) {
    metodos.set(
      pagina.numero,
      marcadas.has(pagina.numero)
        ? "markdown"
        : pagina === nativasPorNumero.get(pagina.numero)
          ? "pdf"
          : "ocr",
    );
  }

  const questoes = formatadas.map((q) => {
    const paginas = q.paginas;
    const usadas = [...metodos].filter(
      ([numero]) =>
        paginas && numero >= (paginas.inicioCaso ?? paginas.inicio) && numero <= paginas.fim,
    );
    const tipos = new Set(usadas.map(([, metodo]) => metodo));
    const original = porNumero.get(q.numero);
    const compativel =
      original?.tipo === q.tipo &&
      original.paginas &&
      paginas &&
      original.paginas.inicio <= paginas.fim &&
      original.paginas.fim >= paginas.inicio &&
      JSON.stringify(original.alternativas) === JSON.stringify(q.alternativas);
    const verificada = tipos.has("markdown")
      ? {
          ...q,
          resposta: compativel ? (original?.resposta ?? "") : "",
          anulada: compativel && original?.anulada,
        }
      : q;
    const [montada] = montarQuestoes(
      [verificada],
      { ...config, anoPadrao: null },
      {
        loteId: lote.loteId,
        nomeArquivo: lote.nomeArquivo,
        arquivoId: lote.arquivoId,
        metodo: tipos.size > 1 ? "misto" : ([...tipos][0] ?? "pdf"),
      },
    );
    return { ...montada, extracaoRevisada: false };
  });
  return { questoes, suspeitas: paginasSuspeitas(mistas, dados.markdown) };
}

export function integrarReprocessamento(
  atuais: Questao[],
  extraidas: Questao[],
  lote: LotePdf,
  alternativasEsperadas: number,
) {
  const conhecidas = new Set(lote.numerosConhecidos);
  const novas = new Map(extraidas.map((q) => [q.fonte!.numeroOriginal, q]));
  for (const q of atuais) {
    if (q.fonte?.loteId === lote.loteId) conhecidas.add(q.fonte.numeroOriginal);
  }
  const atualizadas = atuais.map((q) => {
    const origem = q.fonte;
    if (origem?.loteId !== lote.loteId) return q;
    const nova = novas.get(origem.numeroOriginal);
    const paginas = nova?.fonte?.paginas;
    if (
      !nova ||
      !nova.fonte ||
      !paginas ||
      !origem.paginas ||
      paginas.inicio > origem.paginas.fim ||
      paginas.fim < origem.paginas.inicio
    )
      return q;
    const avisos = nova.avisos.includes("GAP_NUMERACAO")
      ? q.avisos
      : q.avisos.filter((aviso) => aviso !== "GAP_NUMERACAO");
    if (q.extracaoRevisada !== false || q.origemGabarito || q.recortes?.length) {
      return avisos.length === q.avisos.length ? q : { ...q, avisos };
    }
    return recalcularAvisos(
      {
        ...q,
        avisos,
        tipo: nova.tipo,
        enunciado: nova.enunciado,
        alternativas: nova.alternativas,
        resposta: nova.resposta,
        explicacao: nova.explicacao,
        anulada: nova.anulada,
        casoCompartilhado: nova.casoCompartilhado,
        fonte: { ...nova.fonte, versao: origem.versao },
      },
      alternativasEsperadas,
    );
  });
  const acrescentadas = extraidas.filter((q) => !conhecidas.has(q.fonte!.numeroOriginal));
  const versoes = new Set(
    atuais.filter((q) => q.fonte?.loteId === lote.loteId).map((q) => q.fonte?.versao),
  );
  const versao = versoes.size === 1 ? [...versoes][0] : undefined;
  const doLote = [
    ...atualizadas.filter((q) => q.fonte?.loteId === lote.loteId),
    ...acrescentadas.map((q) => ({ ...q, fonte: { ...q.fonte!, versao } })),
  ].sort((a, b) => a.fonte!.numeroOriginal - b.fonte!.numeroOriginal);
  const integradas: Questao[] = [];
  let inseridas = false;
  for (const q of atualizadas) {
    if (q.fonte?.loteId !== lote.loteId) integradas.push(q);
    else if (!inseridas) {
      integradas.push(...doLote);
      inseridas = true;
    }
  }
  if (!inseridas) integradas.push(...doLote);
  return {
    questoes: integradas,
    numerosConhecidos: [...new Set([...conhecidas, ...novas.keys()])].sort((a, b) => a - b),
    acrescentadas: acrescentadas.length,
  };
}

export function listarPdfs(lotes: LotePdf[] | undefined, questoes: Questao[]): LotePdf[] {
  const porId = new Map((lotes ?? []).map((lote) => [lote.loteId, lote]));
  for (const { fonte } of questoes) {
    if (!fonte?.arquivoId || porId.has(fonte.loteId)) continue;
    porId.set(fonte.loteId, {
      loteId: fonte.loteId,
      arquivoId: fonte.arquivoId,
      nomeArquivo: fonte.nomeArquivo,
      totalPaginas: 0,
      paginasSuspeitas: [],
      paginasOcr: [],
      paginasMarkdown: [],
      numerosConhecidos: [],
    });
  }
  return [...porId.values()];
}
