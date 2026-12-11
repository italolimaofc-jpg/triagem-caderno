import type { BandaPagina, ItemTexto, Linha, PaginaLida } from '../../types';
import { limparLinhaMarkdown } from '../regex';
import { MARCADOR_DIVISOR } from '../divisores';
export { MARCADOR_DIVISOR } from '../divisores';

/** Itens/linhas com largura acima disso (da página) são tratados como bloco único. */
const LIMITE_LARGURA = 0.65;
/** Vão máximo entre itens para uma linha ainda ser considerada contínua. */
const VAO_CONTINUO = 0.04;
const BINS = 100;

interface LinhaVisual {
  itens: ItemTexto[];
  larga: boolean;
}

interface Segmento {
  larga: boolean;
  linhas: LinhaVisual[];
}

/* ───────────── Agrupamento por posição vertical ───────────── */

function agruparPorY(itens: ItemTexto[]): ItemTexto[][] {
  const ordenados = [...itens].sort((a, b) => a.y - b.y || a.x - b.x);
  const grupos: ItemTexto[][] = [];
  for (const it of ordenados) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo) {
      const tolerancia = Math.max(2, Math.min(it.h, ultimo[0].h) * 0.5);
      if (Math.abs(it.y - ultimo[0].y) <= tolerancia) {
        ultimo.push(it);
        continue;
      }
    }
    grupos.push([it]);
  }
  return grupos.map((g) => g.sort((a, b) => a.x - b.x));
}

function ehLarga(grupo: ItemTexto[], larguraPagina: number): boolean {
  if (grupo.some((i) => i.w > LIMITE_LARGURA * larguraPagina)) return true;
  const xMin = grupo[0].x;
  const xMax = Math.max(...grupo.map((i) => i.x + i.w));
  let maiorVao = 0;
  for (let i = 1; i < grupo.length; i++) {
    maiorVao = Math.max(maiorVao, grupo[i].x - (grupo[i - 1].x + grupo[i - 1].w));
  }
  return xMax - xMin > LIMITE_LARGURA * larguraPagina && maiorVao < VAO_CONTINUO * larguraPagina;
}

/* ───────────── Histograma de x → calha entre colunas ───────────── */

function acharCalha(itensEstreitos: ItemTexto[], larguraPagina: number): number | null {
  if (itensEstreitos.length < 6) return null;
  const cobertura = new Array<number>(BINS).fill(0);
  for (const it of itensEstreitos) {
    const ini = Math.max(0, Math.floor((it.x / larguraPagina) * BINS));
    const fim = Math.min(BINS - 1, Math.floor(((it.x + it.w) / larguraPagina) * BINS));
    for (let b = ini; b <= fim; b++) cobertura[b] += 1;
  }
  const total = cobertura.reduce((s, v) => s + v, 0);
  if (total === 0) return null;

  // Tolera poucos itens atravessando a calha (ex.: linha de rodapé um pouco mais larga).
  const tolerancia = Math.floor(itensEstreitos.length * 0.06);
  let melhorIni = -1;
  let melhorTam = 0;
  let b = Math.floor(BINS * 0.3);
  const limite = Math.floor(BINS * 0.7);
  while (b <= limite) {
    if (cobertura[b] <= tolerancia) {
      let fim = b;
      while (fim + 1 < BINS && cobertura[fim + 1] <= tolerancia) fim++;
      if (fim - b + 1 > melhorTam) {
        melhorTam = fim - b + 1;
        melhorIni = b;
      }
      b = fim + 1;
    } else {
      b++;
    }
  }
  if (melhorTam < 2) return null;

  let esquerda = 0;
  for (let i = 0; i < melhorIni; i++) esquerda += cobertura[i];
  const direita = total - esquerda;
  if (esquerda < total * 0.15 || direita < total * 0.15) return null;

  return ((melhorIni + melhorTam / 2) / BINS) * larguraPagina;
}

/* ───────────── Texto da linha ───────────── */

function textoDaLinha(itens: ItemTexto[]): string {
  let s = '';
  let fim = -Infinity;
  for (const it of itens) {
    if (s && it.x - fim > it.h * 0.15 && !s.endsWith(' ') && !it.str.startsWith(' ')) s += ' ';
    s += it.str;
    fim = it.x + it.w;
  }
  return s.replace(/\s+/g, ' ').trim();
}

const RE_RUIDO_PAGINA = /^(?:\d{1,3}|p[áa]gina\s+\d+(?:\s*(?:de|\/)\s*\d+)?|\d+\s*\/\s*\d+)$/i;

function ehRuidoDePagina(texto: string, y: number, altura: number): boolean {
  const naBorda = y > altura * 0.93 || y < altura * 0.04;
  return naBorda && RE_RUIDO_PAGINA.test(texto);
}

/* ───────────── Página → linhas ───────────── */

const CALHA_FRACAO_MIN = 0.35; // região central: 35% a 65% da largura
const CALHA_FRACAO_MAX = 0.65;
const CALHA_FRACAO_ALTURA_MIN = 0.25; // comprimento significativo
const CALHA_MIN_ITENS_POR_LADO = 5; // evita falso positivo (borda decorativa em página de 1 coluna)
const CALHA_TOLERANCIA = 2;

/**
 * Se houver uma linha vertical física na região central, devolve seu X
 * como calha exata. Caso contrário devolve null (→ fallback no histograma).
 */
export function calhaPorLinhaGrafica(pagina: PaginaLida): number | null {
  const linhas = pagina.linhasGraficas;
  if (!linhas || linhas.length === 0) return null;

  const candidatas = linhas
    .filter(
      (l) =>
        l.orientacao === 'vertical' &&
        l.x1 >= pagina.largura * CALHA_FRACAO_MIN &&
        l.x1 <= pagina.largura * CALHA_FRACAO_MAX &&
        l.comprimento >= pagina.altura * CALHA_FRACAO_ALTURA_MIN,
    )
    .sort((a, b) => b.comprimento - a.comprimento); // a mais longa primeiro

  for (const c of candidatas) {
    let esquerda = 0;
    let direita = 0;
    for (const it of pagina.itens) {
      if (it.x + it.w <= c.x1 + CALHA_TOLERANCIA) esquerda++;
      else if (it.x >= c.x1 - CALHA_TOLERANCIA) direita++;
    }
    if (esquerda >= CALHA_MIN_ITENS_POR_LADO && direita >= CALHA_MIN_ITENS_POR_LADO) {
      return c.x1;
    }
  }
  return null;
}


function linhasDaPagina(pagina: PaginaLida): Linha[] {
  const { largura, altura, numero } = pagina;
  const visuais: LinhaVisual[] = agruparPorY(pagina.itens).map((g) => ({
    itens: g,
    larga: ehLarga(g, largura),
  }));
  if (visuais.length === 0) return [];

  // Segmentos consecutivos: largura total × colunas.
  const segmentos: Segmento[] = [];
  for (const lv of visuais) {
    const ultimo = segmentos[segmentos.length - 1];
    if (ultimo && ultimo.larga === lv.larga) ultimo.linhas.push(lv);
    else segmentos.push({ larga: lv.larga, linhas: [lv] });
  }

  const idxEstreitos = segmentos.map((s, i) => (s.larga ? -1 : i)).filter((i) => i >= 0);
  const primeiroEstreito = idxEstreitos.length ? idxEstreitos[0] : -1;
  const ultimoEstreito = idxEstreitos.length ? idxEstreitos[idxEstreitos.length - 1] : -1;

  const calha = calhaPorLinhaGrafica(pagina) ?? acharCalha(
    segmentos.filter((s) => !s.larga).flatMap((s) => s.linhas.flatMap((l) => l.itens)),
    largura,
  );

  const saida: Linha[] = [];
  const emitir = (grupo: ItemTexto[], banda: BandaPagina, coluna: 0 | 1 | null) => {
    const texto = textoDaLinha(grupo);
    const y = grupo[0].y;
    if (!texto || ehRuidoDePagina(texto, y, altura)) return;
    saida.push({ texto, pagina: numero, y, x: grupo[0].x, banda, coluna });
  };

  segmentos.forEach((seg, i) => {
    if (seg.larga) {
      // Banda superior: antes das colunas; inferior: depois; no meio, trata-se como central.
      let banda: BandaPagina = 'central';
      if (primeiroEstreito === -1 || i < primeiroEstreito) banda = 'superior';
      else if (i > ultimoEstreito) banda = 'inferior';
      for (const lv of seg.linhas) emitir(lv.itens, banda, null);
      return;
    }

    const itens = seg.linhas.flatMap((l) => l.itens);
    if (calha === null) {
      for (const g of agruparPorY(itens)) emitir(g, 'central', null);
      return;
    }
    const esquerda = itens.filter((it) => it.x + it.w / 2 < calha);
    const direita = itens.filter((it) => it.x + it.w / 2 >= calha);
    for (const g of agruparPorY(esquerda)) emitir(g, 'central', 0);
    for (const g of agruparPorY(direita)) emitir(g, 'central', 1);
  });

  return intercalarDivisores(saida, pagina, calha);
}

/** Mantém os mesmos blocos e a mesma ordem de texto; só insere barreiras. */
function intercalarDivisores(linhas: Linha[], pagina: PaginaLida, calha: number | null): Linha[] {
  const tracos = (pagina.linhasGraficas ?? []).filter((l) =>
    l.orientacao === 'horizontal' && l.y1 >= pagina.altura * 0.08 && l.y1 <= pagina.altura * 0.93,
  );
  if (!tracos.length || !linhas.length) return linhas;

  const runs: { linhas: Linha[]; marcadores: Linha[]; coluna: 0 | 1 | null }[] = [];
  for (const linha of linhas) {
    const anterior = runs[runs.length - 1];
    if (anterior && anterior.coluna === linha.coluna && anterior.linhas[0].banda === linha.banda) {
      anterior.linhas.push(linha);
    } else runs.push({ linhas: [linha], marcadores: [], coluna: linha.coluna });
  }
  const area = (coluna: 0 | 1 | null) => {
    const itens = pagina.itens.filter((it) => coluna === null || calha === null ||
      (coluna === 0 ? it.x + it.w <= calha : it.x >= calha));
    const min = Math.min(...itens.map((it) => it.x));
    const max = Math.max(...itens.map((it) => it.x + it.w));
    return { min: coluna === 1 && calha !== null ? Math.max(min, calha) : min,
      max: coluna === 0 && calha !== null ? Math.min(max, calha) : max };
  };
  for (const traco of tracos) {
    const x1 = Math.min(traco.x1, traco.x2);
    const x2 = Math.max(traco.x1, traco.x2);
    const colunas: (0 | 1 | null)[] = calha === null ? [null] : [0, 1];
    let inserido = false;
    for (const coluna of colunas) {
      const { min, max } = area(coluna);
      if (!(max > min) || Math.max(0, Math.min(x2, max) - Math.max(x1, min)) / (max - min) < 0.55) continue;
      const candidatos = runs.filter((r) => r.coluna === coluna);
      const distancia = (r: typeof runs[number]) => Math.max(
        r.linhas[0].y - traco.y1, traco.y1 - r.linhas[r.linhas.length - 1].y, 0,
      );
      candidatos.sort((a, b) => distancia(a) - distancia(b));
      const run = candidatos[0];
      if (!run) continue;
      // Um traço dentro de um bloco largo pertence àquele bloco, não a colunas distantes.
      if (calha !== null && runs.some((r) => r.coluna === null && traco.y1 >= r.linhas[0].y &&
        traco.y1 <= r.linhas[r.linhas.length - 1].y)) continue;
      run.marcadores.push({ texto: MARCADOR_DIVISOR, pagina: pagina.numero, y: traco.y1,
        x: Math.max(x1, min), banda: run.linhas[0].banda, coluna });
      inserido = true;
    }
    if (!inserido && calha !== null) {
      const { min, max } = area(null);
      if (!(max > min) || Math.max(0, Math.min(x2, max) - Math.max(x1, min)) / (max - min) < 0.55) continue;
      const candidatos = runs.filter((r) => r.coluna === null).sort((a, b) =>
        Math.min(...a.linhas.map((l) => Math.abs(l.y - traco.y1))) -
        Math.min(...b.linhas.map((l) => Math.abs(l.y - traco.y1))));
      const run = candidatos[0];
      if (run) run.marcadores.push({ texto: MARCADOR_DIVISOR, pagina: pagina.numero, y: traco.y1,
        x: Math.max(x1, min), banda: run.linhas[0].banda, coluna: null });
    }
  }
  const resultado: Linha[] = [];
  for (const run of runs) {
    const marcadores = run.marcadores.sort((a, b) => a.y - b.y);
    let i = 0;
    const emitir = (linha: Linha) => {
      if (linha.texto !== MARCADOR_DIVISOR || resultado[resultado.length - 1]?.texto !== MARCADOR_DIVISOR) resultado.push(linha);
    };
    for (const linha of run.linhas) {
      while (i < marcadores.length && marcadores[i].y <= linha.y) emitir(marcadores[i++]);
      emitir(linha);
    }
    while (i < marcadores.length) emitir(marcadores[i++]);
  }
  return resultado;
}

export function construirLinhas(paginas: PaginaLida[]): Linha[] {
  return paginas.flatMap((p) => linhasDaPagina(p)).filter((linha, i, todas) =>
    linha.texto !== MARCADOR_DIVISOR || todas[i - 1]?.texto !== MARCADOR_DIVISOR,
  );
}

/** Entrada em texto/Markdown (.md, .txt): uma Linha por linha do arquivo. */
export function linhasDeTexto(conteudo: string, preservarMarkdown = false): Linha[] {
  return conteudo
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((bruta, i): Linha => ({
      texto: limparLinhaMarkdown(bruta).trim(),
      ...(preservarMarkdown ? { markdownOriginal: bruta } : {}),
      pagina: 1,
      y: i,
      x: 0,
      banda: 'central',
      coluna: null,
    }))
    .filter((l) => preservarMarkdown || l.texto.length > 0);
}
