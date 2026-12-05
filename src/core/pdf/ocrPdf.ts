import type { ItemTexto, PaginaLida } from '../../types';
import type { Worker } from 'tesseract.js';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';

export interface ProgressoOcr {
  paginaAtual: number;
  indicePagina: number;
  totalPaginas: number;
  progresso: number;
  status: string;
}

interface LinhaOcr {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
export interface BlocoOcr {
  paragraphs: { lines: LinhaOcr[] }[];
}

/** Conversão pura de coordenadas OCR para a linha de base do leitor PDF. */
export function converterLinhasOcr(blocos: readonly BlocoOcr[] | null, escala: number, pagina: number): ItemTexto[] {
  return (blocos ?? []).flatMap((bloco) => bloco.paragraphs.flatMap((paragrafo) =>
    paragrafo.lines.filter((linha) => linha.text.trim()).map((linha) => ({
      str: linha.text.trim(), x: linha.bbox.x0 / escala, y: linha.bbox.y1 / escala,
      w: (linha.bbox.x1 - linha.bbox.x0) / escala,
      h: (linha.bbox.y1 - linha.bbox.y0) / escala, pagina,
    }))),
  );
}

export async function executarOcrPdf(
  arquivo: Blob,
  opcoes: { onProgresso: (p: ProgressoOcr) => void; signal?: AbortSignal; paginas?: number[] },
): Promise<PaginaLida[]> {
  const { signal, onProgresso } = opcoes;
  const erroAbort = () => new DOMException('Reconhecimento cancelado.', 'AbortError');
  if (signal?.aborted) throw erroAbort();

  let worker: Worker | null = null;
  let terminacao: Promise<unknown> | null = null;
  let documento: PDFDocumentProxy | null = null;
  let carregamento: PDFDocumentLoadingTask | null = null;
  let destruicao: Promise<void> | null = null;
  let render: RenderTask | null = null;
  let rejeitarAbort: (motivo: DOMException) => void = () => {};
  const abort = new Promise<never>((_, reject) => { rejeitarAbort = reject; });
  const terminar = () => {
    if (worker && !terminacao) terminacao = worker.terminate().catch(() => {});
    return terminacao;
  };
  const destruir = () => {
    if (!destruicao && carregamento) destruicao = carregamento.destroy().catch(() => {});
    return destruicao;
  };
  const cancelar = () => {
    rejeitarAbort(erroAbort());
    render?.cancel();
    void terminar();
    void destruir();
  };
  signal?.addEventListener('abort', cancelar, { once: true });
  const esperar = <T,>(promessa: Promise<T>): Promise<T> => Promise.race([promessa, abort]);
  let paginaAtual = 0;
  let indicePagina = 0;
  let totalPaginas = 0;
  const informar = (progresso: number, status: string) => {
    if (!signal?.aborted)
      onProgresso({ paginaAtual, indicePagina, totalPaginas, progresso, status });
  };

  try {
    informar(0, 'Preparando reconhecimento no navegador');
    const [pdfjs, workerUrl, tesseract] = await esperar(Promise.all([
      import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), import('tesseract.js'),
    ]));
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
    const data = new Uint8Array(await esperar(arquivo.arrayBuffer()));
    carregamento = pdfjs.getDocument({ data });
    documento = await esperar(carregamento.promise);
    const selecionadas = opcoes.paginas
      ? [...new Set(opcoes.paginas)].sort((a, b) => a - b)
      : Array.from({ length: documento.numPages }, (_, i) => i + 1);
    if (selecionadas.some((n) => !Number.isInteger(n) || n < 1 || n > documento!.numPages)) {
      throw new Error("A seleção contém páginas fora do PDF.");
    }
    totalPaginas = selecionadas.length;
    if (!totalPaginas) return [];
    // O callback também limpa um worker que só termine de inicializar após o cancelamento.
    const criacao = tesseract.createWorker('por', undefined, {
        logger: (p) =>
          informar(
            p.progress,
            indicePagina ? "Reconhecendo página" : "Preparando idioma português",
          ),
    }).then((criado) => {
      worker = criado;
      if (signal?.aborted) void terminar();
      return criado;
    });
    const reconhecedor = await esperar(criacao);
    const paginas: PaginaLida[] = [];
    for (const n of selecionadas) {
      paginaAtual = n;
      indicePagina++;
      informar(0, 'Reconhecendo página');
      const pagina = await esperar(documento.getPage(n));
      const canvas = document.createElement('canvas');
      const escala = 2;
      try {
        const viewport = pagina.getViewport({ scale: escala });
        const original = pagina.getViewport({ scale: 1 });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        render = pagina.render({ canvas, viewport });
        await esperar(render.promise);
        render = null;
        const resultado = await esperar(reconhecedor.recognize(canvas, {}, { blocks: true }));
        paginas.push({ numero: n, largura: original.width, altura: original.height,
          itens: converterLinhasOcr(resultado.data.blocks, escala, n), linhasGraficas: [] });
        informar(1, 'Página reconhecida');
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        pagina.cleanup();
      }
    }
    return paginas;
  } catch (erro) {
    if (signal?.aborted) throw erroAbort();
    throw erro;
  } finally {
    signal?.removeEventListener('abort', cancelar);
    await terminar();
    await destruir();
  }
}