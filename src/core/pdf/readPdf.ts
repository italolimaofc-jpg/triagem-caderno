import { prepararPdf } from "./documento";
import type { ItemTexto, LinhaGrafica, PaginaLida } from '../../types';

export const MIN_CARACTERES_POR_PAGINA = 10;

export class PdfEscaneadoError extends Error {
  readonly paginasSemTexto: number[];

  constructor(
    paginasSemTexto: number[] = [],
    mensagem = 'Este PDF parece ser uma imagem/escaneado sem camada de texto selecionável.',
  ) {
    super(mensagem);
    this.name = 'PdfEscaneadoError';
    this.paginasSemTexto = paginasSemTexto;
    Object.setPrototypeOf(this, PdfEscaneadoError.prototype);
  }
}

export interface ResultadoLeitura {
  paginas: PaginaLida[];
  /** Páginas com menos de 10 caracteres vetoriais (podem ser imagens). */
  paginasSemTexto: number[];
  mediaCaracteres: number;
}

interface ItemPdf {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

const contarCaracteres = (itens: ItemTexto[]): number =>
  itens.reduce((soma, i) => soma + i.str.replace(/\s/g, '').length, 0);

type Matriz = [number, number, number, number, number, number];

interface Ponto {
  x: number;
  y: number;
}

interface Subcaminho {
  pontos: Ponto[];
  fechado: boolean;
  curvo: boolean;
}

interface Segmento {
  orientacao: 'vertical' | 'horizontal';
  /** x (vertical) ou y (horizontal), em coordenadas de viewport */
  fixo: number;
  ini: number;
  fim: number;
}

// Estruturas mínimas do pdf.js (evita depender de caminhos internos de tipos)
interface PaginaPdfMinima {
  getOperatorList(): Promise<{ fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }>;
}
interface ViewportMinimo {
  transform: number[];
  width: number;
  height: number;
}

function numeros(valor: unknown): ArrayLike<number> | null {
  if (Array.isArray(valor) || (ArrayBuffer.isView(valor) && !(valor instanceof DataView))) {
    return valor as ArrayLike<number>;
  }
  return null;
}

const TOLERANCIA_EIXO = 2; // Δx (vertical) ou Δy (horizontal) máximos
const FRACAO_MIN_VERTICAL = 0.25; // comprimento >= 25% da altura
const FRACAO_MIN_HORIZONTAL = 0.2; // comprimento >= 20% da largura
const TOLERANCIA_AGRUPAMENTO = 1.5; // une traços quase colineares
const TOLERANCIA_LACUNA = 2; // une traços contíguos (linha desenhada em pedaços)
const MAX_SEGMENTOS = 50_000; // proteção contra PDFs vetoriais gigantes (mapas, CAD)

// DrawOPS do pdf.js >= 5 (constructPath com operações intercaladas às coordenadas)
const DRAW_MOVE = 0;
const DRAW_LINE = 1;
const DRAW_CURVE = 2;
const DRAW_QUAD = 3;
const DRAW_CLOSE = 4;

/** Aplica m primeiro e depois n (convenção de vetor-linha do PDF). */
function multiplicar(m: ArrayLike<number>, n: ArrayLike<number>): Matriz {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function aplicar(m: Matriz, x: number, y: number): Ponto {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

/** Constrói subcaminhos já convertidos para o espaço do viewport. */
class ConstrutorCaminho {
  subs: Subcaminho[] = [];
  private atual: Subcaminho | null = null;
  constructor(private readonly ctm: Matriz) {}

  mover(x: number, y: number) {
    this.atual = { pontos: [aplicar(this.ctm, x, y)], fechado: false, curvo: false };
    this.subs.push(this.atual);
  }
  linha(x: number, y: number) {
    if (!this.atual) {
      this.mover(x, y);
      return;
    }
    this.atual.pontos.push(aplicar(this.ctm, x, y));
  }
  /** Curvas não viram segmentos retos: só reposicionamos o ponto corrente. */
  curva(x: number, y: number) {
    this.atual = { pontos: [aplicar(this.ctm, x, y)], fechado: false, curvo: true };
    this.subs.push(this.atual);
  }
  fechar() {
    if (this.atual && !this.atual.curvo && this.atual.pontos.length > 1) this.atual.fechado = true;
  }
  retangulo(x: number, y: number, w: number, h: number) {
    this.mover(x, y);
    this.linha(x + w, y);
    this.linha(x + w, y + h);
    this.linha(x, y + h);
    this.fechar();
    this.atual = null;
  }
}

/** pdf.js < 5: args = [ops[], coords[]]; o pintar vem em operador separado. */
function lerCaminhoLegado(
  OPS: Record<string, number>,
  ops: ArrayLike<number>,
  coords: ArrayLike<number>,
  b: ConstrutorCaminho,
) {
  let c = 0;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op === OPS['moveTo']) {
      b.mover(coords[c], coords[c + 1]);
      c += 2;
    } else if (op === OPS['lineTo']) {
      b.linha(coords[c], coords[c + 1]);
      c += 2;
    } else if (op === OPS['curveTo']) {
      b.curva(coords[c + 4], coords[c + 5]);
      c += 6;
    } else if (op === OPS['curveTo2'] || op === OPS['curveTo3']) {
      b.curva(coords[c + 2], coords[c + 3]);
      c += 4;
    } else if (op === OPS['rectangle']) {
      b.retangulo(coords[c], coords[c + 1], coords[c + 2], coords[c + 3]);
      c += 4;
    } else if (op === OPS['closePath']) {
      b.fechar();
    }
  }
}

/** pdf.js >= 5: args = [opPintura, [dados], minMax]; dados = [DrawOP, ...coords, DrawOP, ...]. */
function lerCaminhoV5(dados: ArrayLike<number>, b: ConstrutorCaminho) {
  let i = 0;
  while (i < dados.length) {
    const op = dados[i++];
    if (op === DRAW_MOVE) {
      b.mover(dados[i], dados[i + 1]);
      i += 2;
    } else if (op === DRAW_LINE) {
      b.linha(dados[i], dados[i + 1]);
      i += 2;
    } else if (op === DRAW_CURVE) {
      b.curva(dados[i + 4], dados[i + 5]);
      i += 6;
    } else if (op === DRAW_QUAD) {
      b.curva(dados[i + 2], dados[i + 3]);
      i += 4;
    } else if (op === DRAW_CLOSE) {
      b.fechar();
    } else {
      return; // formato desconhecido: aborta sem quebrar
    }
  }
}

function emitirSegmentosTracados(sub: Subcaminho, segs: Segmento[]) {
  const p = sub.pontos;
  const total = sub.fechado ? p.length : p.length - 1;
  for (let i = 0; i < total; i++) {
    const a = p[i];
    const z = p[(i + 1) % p.length];
    const dx = Math.abs(z.x - a.x);
    const dy = Math.abs(z.y - a.y);
    if (dx <= TOLERANCIA_EIXO && dy > TOLERANCIA_EIXO) {
      segs.push({ orientacao: 'vertical', fixo: (a.x + z.x) / 2, ini: Math.min(a.y, z.y), fim: Math.max(a.y, z.y) });
    } else if (dy <= TOLERANCIA_EIXO && dx > TOLERANCIA_EIXO) {
      segs.push({ orientacao: 'horizontal', fixo: (a.y + z.y) / 2, ini: Math.min(a.x, z.x), fim: Math.max(a.x, z.x) });
    }
  }
}

/** Retângulos finos preenchidos (muito comuns como "régua" de divisão). */
function emitirRetanguloFino(sub: Subcaminho, segs: Segmento[]) {
  if (sub.curvo || sub.pontos.length < 3) return;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { x, y } of sub.pontos) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= TOLERANCIA_EIXO && h > TOLERANCIA_EIXO) {
    segs.push({ orientacao: 'vertical', fixo: (minX + maxX) / 2, ini: minY, fim: maxY });
  } else if (h <= TOLERANCIA_EIXO && w > TOLERANCIA_EIXO) {
    segs.push({ orientacao: 'horizontal', fixo: (minY + maxY) / 2, ini: minX, fim: maxX });
  }
}

function pintar(pintura: number, subs: Subcaminho[], segs: Segmento[], OPS: Record<string, number>) {
  const fechaTracado = [OPS['closeStroke'], OPS['closeFillStroke'], OPS['closeEOFillStroke']];
  const tracado = [OPS['stroke'], OPS['closeStroke'], OPS['fillStroke'], OPS['eoFillStroke'], OPS['closeFillStroke'], OPS['closeEOFillStroke']];
  const preenche = [OPS['fill'], OPS['eoFill'], OPS['fillStroke'], OPS['eoFillStroke'], OPS['closeFillStroke'], OPS['closeEOFillStroke']];

  const doTracado = tracado.includes(pintura);
  const doPreenchimento = preenche.includes(pintura);
  if (!doTracado && !doPreenchimento) return; // endPath (clip) e afins: ignora

  if (fechaTracado.includes(pintura) && subs.length) {
    const ultimo = subs[subs.length - 1];
    if (!ultimo.curvo && ultimo.pontos.length > 1) ultimo.fechado = true;
  }

  for (const sub of subs) {
    if (doTracado) emitirSegmentosTracados(sub, segs);
    else emitirRetanguloFino(sub, segs);
  }
}

/** Une traços colineares/contíguos e aplica os limiares de comprimento. */
function consolidar(segs: Segmento[], largura: number, altura: number, pagina: number): LinhaGrafica[] {
  const saida: LinhaGrafica[] = [];

  for (const orientacao of ['vertical', 'horizontal'] as const) {
    const doTipo = segs.filter((s) => s.orientacao === orientacao).sort((a, b) => a.fixo - b.fixo);
    const grupos: Segmento[][] = [];
    let grupo: Segmento[] = [];
    for (const s of doTipo) {
      if (grupo.length && s.fixo - grupo[grupo.length - 1].fixo > TOLERANCIA_AGRUPAMENTO) {
        grupos.push(grupo);
        grupo = [];
      }
      grupo.push(s);
    }
    if (grupo.length) grupos.push(grupo);

    const minimo = orientacao === 'vertical' ? FRACAO_MIN_VERTICAL * altura : FRACAO_MIN_HORIZONTAL * largura;
    const limiteFixo = orientacao === 'vertical' ? largura : altura;

    const emitir = (ini: number, fim: number, soma: number, n: number) => {
      const comprimento = fim - ini;
      const fixo = soma / n;
      if (comprimento < minimo || fixo < 0 || fixo > limiteFixo) return;
      saida.push(
        orientacao === 'vertical'
          ? { orientacao, x1: fixo, x2: fixo, y1: ini, y2: fim, comprimento, pagina }
          : { orientacao, y1: fixo, y2: fixo, x1: ini, x2: fim, comprimento, pagina },
      );
    };

    for (const g of grupos) {
      g.sort((a, b) => a.ini - b.ini);
      let ini = g[0].ini;
      let fim = g[0].fim;
      let soma = g[0].fixo;
      let n = 1;
      for (let k = 1; k < g.length; k++) {
        const s = g[k];
        if (s.ini <= fim + TOLERANCIA_LACUNA) {
          fim = Math.max(fim, s.fim);
          soma += s.fixo;
          n++;
        } else {
          emitir(ini, fim, soma, n);
          ini = s.ini;
          fim = s.fim;
          soma = s.fixo;
          n = 1;
        }
      }
      emitir(ini, fim, soma, n);
    }
  }

  return saida;
}

/**
 * Extrai linhas verticais/horizontais contínuas do operator list.
 * Qualquer falha (PDF malformado, formato de operador inesperado) devolve [].
 */
export async function extrairLinhasGraficas(
  pagina: PaginaPdfMinima,
  vp: ViewportMinimo,
  OPS: Record<string, number>,
  numero: number,
): Promise<LinhaGrafica[]> {
  try {
    const { fnArray, argsArray } = await pagina.getOperatorList();

    // Começa pela matriz do viewport: tudo sai em coordenadas de viewport
    // (origem no topo-esquerdo, igual ao ItemTexto).
    let ctm: Matriz = [vp.transform[0], vp.transform[1], vp.transform[2], vp.transform[3], vp.transform[4], vp.transform[5]];
    const pilha: Matriz[] = [];
    const segs: Segmento[] = [];
    let pendentes: Subcaminho[] = []; // caminhos legados aguardando o operador de pintura

    for (let i = 0; i < fnArray.length; i++) {
      if (segs.length > MAX_SEGMENTOS) break;
      const fn = fnArray[i];
      const args = (argsArray[i] ?? []) as readonly unknown[];

      switch (fn) {
        case OPS['save']:
          pilha.push(ctm);
          break;
        case OPS['restore']:
          if (pilha.length) ctm = pilha.pop() as Matriz;
          break;
        case OPS['transform']:
          if (args && args.length >= 6) ctm = multiplicar(args as number[], ctm);
          break;
        case OPS['paintFormXObjectBegin']:
          pilha.push(ctm);
          {
            const matriz = numeros(args[0]);
            if (matriz && matriz.length >= 6) ctm = multiplicar(matriz, ctm);
          }
          break;
        case OPS['paintFormXObjectEnd']:
          if (pilha.length) ctm = pilha.pop() as Matriz;
          break;
        case OPS['constructPath']: {
          if (!args) break;
          const b = new ConstrutorCaminho(ctm);
          if (typeof args[0] === 'number') {
            // pdf.js >= 5: o operador de pintura já vem junto
            const bruto = args[1];
            const dados = numeros(Array.isArray(bruto) && typeof bruto[0] === 'object' ? bruto[0] : bruto);
            if (dados) lerCaminhoV5(dados, b);
            pintar(args[0], b.subs, segs, OPS);
          } else if (args[0] && args[1]) {
            // pdf.js < 5: acumula até o operador de pintura
            const ops = numeros(args[0]);
            const coords = numeros(args[1]);
            if (ops && coords) lerCaminhoLegado(OPS, ops, coords, b);
            pendentes.push(...b.subs);
          }
          break;
        }
        case OPS['stroke']:
        case OPS['closeStroke']:
        case OPS['fill']:
        case OPS['eoFill']:
        case OPS['fillStroke']:
        case OPS['eoFillStroke']:
        case OPS['closeFillStroke']:
        case OPS['closeEOFillStroke']:
          if (pendentes.length) pintar(fn, pendentes, segs, OPS);
          pendentes = [];
          break;
        case OPS['endPath']:
          pendentes = [];
          break;
        default:
          break;
      }
    }

    return consolidar(segs, vp.width, vp.height, numero);
  } catch {
    return [];
  }
}


export async function lerPdf(
  arquivo: File | Blob,
  aoProgredir?: (atual: number, total: number) => void,
  opcoes: { aceitarSemTexto?: boolean; signal?: AbortSignal } = {},
): Promise<ResultadoLeitura> {
  // Import dinâmico: pdf.js só roda no navegador (evita problemas de SSR).
  opcoes.signal?.throwIfAborted();
  const pdfjs = await prepararPdf();

  const dados = new Uint8Array(await arquivo.arrayBuffer());
  opcoes.signal?.throwIfAborted();
  const tarefa = pdfjs.getDocument({ data: dados });
  let destruicao: Promise<void> | undefined;
  const destruir = () => (destruicao ??= tarefa.destroy().catch(() => {}));
  const cancelar = () => {
    void destruir();
  };
  opcoes.signal?.addEventListener("abort", cancelar, { once: true });

  const paginas: PaginaLida[] = [];
  const paginasSemTexto: number[] = [];
  let totalCaracteres = 0;

  try {
    const doc = await tarefa.promise;
    for (let n = 1; n <= doc.numPages; n++) {
      opcoes.signal?.throwIfAborted();
      const pagina = await doc.getPage(n);
      const vp = pagina.getViewport({ scale: 1 });
      const conteudo = await pagina.getTextContent();

      const itens: ItemTexto[] = [];
      for (const bruto of conteudo.items) {
        if (!('str' in bruto)) continue;
        const it = bruto as unknown as ItemPdf;
        if (!it.str || !it.str.trim()) continue;
        const altura = it.height || Math.abs(it.transform[3]) || 10;
        itens.push({
          str: it.str,
          x: it.transform[4],
          y: vp.height - it.transform[5],
          w: it.width,
          h: altura,
          pagina: n,
        });
      }

      const caracteres = contarCaracteres(itens);
      totalCaracteres += caracteres;
      if (caracteres < MIN_CARACTERES_POR_PAGINA) paginasSemTexto.push(n);

      const linhasGraficas = await extrairLinhasGraficas(pagina, vp, pdfjs.OPS, n);
      paginas.push({ numero: n, largura: vp.width, altura: vp.height, itens, linhasGraficas });
      pagina.cleanup();
      aoProgredir?.(n, doc.numPages);
    }
  } finally {
    opcoes.signal?.removeEventListener("abort", cancelar);
    await destruir();
  }

  const mediaCaracteres = paginas.length ? totalCaracteres / paginas.length : 0;
  if (
    !opcoes.aceitarSemTexto &&
    (paginas.length === 0 || mediaCaracteres < MIN_CARACTERES_POR_PAGINA)
  ) {
    throw new PdfEscaneadoError(paginasSemTexto);
  }

  return { paginas, paginasSemTexto, mediaCaracteres };
}
