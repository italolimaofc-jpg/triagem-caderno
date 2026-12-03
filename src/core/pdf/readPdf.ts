import type { ItemTexto, PaginaLida } from '../../types';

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

export async function lerPdf(
  arquivo: File | Blob,
  aoProgredir?: (atual: number, total: number) => void,
): Promise<ResultadoLeitura> {
  // Import dinâmico: pdf.js só roda no navegador (evita problemas de SSR).
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const doc = await pdfjs.getDocument({ data: dados }).promise;

  const paginas: PaginaLida[] = [];
  const paginasSemTexto: number[] = [];
  let totalCaracteres = 0;

  try {
    for (let n = 1; n <= doc.numPages; n++) {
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

      paginas.push({ numero: n, largura: vp.width, altura: vp.height, itens });
      pagina.cleanup();
      aoProgredir?.(n, doc.numPages);
    }
  } finally {
    void (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }

  const mediaCaracteres = paginas.length ? totalCaracteres / paginas.length : 0;
  if (paginas.length === 0 || mediaCaracteres < MIN_CARACTERES_POR_PAGINA) {
    throw new PdfEscaneadoError(paginasSemTexto);
  }

  return { paginas, paginasSemTexto, mediaCaracteres };
}
