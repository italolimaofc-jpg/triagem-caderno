import { beforeEach, describe, expect, it, vi } from 'vitest';
import { construirLinhas, linhasDeTexto, MARCADOR_DIVISOR } from '../core/pdf/buildLines';
import { parseQuestoes } from '../core/parser/parseQuestoes';
import { converterLinhasOcr, executarOcrPdf } from '../core/pdf/ocrPdf';
import { useStore } from '../store/useStore';
import { montarQuestoes } from '../core/montar';
import type { ItemTexto, LinhaGrafica, PaginaLida } from '../types';

const mocks = vi.hoisted(() => {
  const recognize = vi.fn();
  const terminate = vi.fn(async () => {});
  const createWorker = vi.fn();
  const cleanup = vi.fn();
  const render = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }));
  const pagina = { getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    render, cleanup };
  const destroy = vi.fn(async () => {});
  const doc = { numPages: 1, getPage: vi.fn(async () => pagina) };
  return {
    recognize,
    terminate,
    createWorker,
    cleanup,
    render,
    destroy,
    doc,
    lerPdf: vi.fn(),
    guardarArquivo: vi.fn(async (blob: Blob) =>
      (blob.type === "application/pdf" ? "a" : "b").repeat(64),
    ),
    lerRecursos: vi.fn(),
  };
});
vi.mock('tesseract.js', () => ({ createWorker: mocks.createWorker }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.resolve(mocks.doc), destroy: mocks.destroy }) }));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/pdf.worker.mjs' }));
vi.mock('../core/pdf/readPdf', async (importOriginal) => ({
  ...await importOriginal<typeof import('../core/pdf/readPdf')>(), lerPdf: mocks.lerPdf,
}));
vi.mock("../lib/arquivosLocais", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/arquivosLocais")>()),
  guardarArquivo: mocks.guardarArquivo,
  lerRecursos: mocks.lerRecursos,
}));

const item = (str: string, y: number, x = 60, w = 180): ItemTexto => ({ str, y, x, w, h: 10, pagina: 1 });
const traco = (y: number, x1 = 60, x2 = 240): LinhaGrafica => ({
  orientacao: 'horizontal', x1, x2, y1: y, y2: y, comprimento: x2 - x1, pagina: 1,
});
const pagina = (itens: ItemTexto[], linhasGraficas: LinhaGrafica[]): PaginaLida => ({
  numero: 1, largura: 600, altura: 800, itens, linhasGraficas,
});
const blocos = [{ paragraphs: [{ lines: [
  { text: 'Questão 1', bbox: { x0: 120, y0: 180, x1: 480, y1: 200 } },
  { text: 'Descreva a conduta clínica adequada.', bbox: { x0: 120, y0: 220, x1: 480, y1: 240 } },
] }] }];
const arquivo = () => {
  const file = new File(['pdf'], 'escaneado.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(3) });
  return file;
};
async function importarPdf() {
  const file = arquivo();
  mocks.lerPdf.mockResolvedValue({ paginas: [pagina([], [])], paginasSemTexto: [1] });
  mocks.lerRecursos.mockResolvedValue(new Map([["a".repeat(64), file]]));
  await useStore.getState().importar(file, false);
  return useStore.getState().lotesPdf![0].loteId;
}
const fazerOcr = (loteId: string) =>
  useStore.getState().reprocessarPdf(loteId, { tipo: "ocr", paginas: [1] });

function pendente<T>() {
  let resolver: (valor: T) => void = () => {};
  const promise = new Promise<T>((resolve) => { resolver = resolve; });
  return { promise, resolver };
}

beforeEach(() => {
  useStore.getState().limparTudo();
  vi.clearAllMocks();
  mocks.doc.numPages = 1;
  mocks.createWorker.mockResolvedValue({ recognize: mocks.recognize, terminate: mocks.terminate });
  mocks.recognize.mockResolvedValue({ data: { blocks: blocos } });
});

describe('Divisores horizontais', () => {
  it('insere em uma coluna por Y sem mudar a ordem do texto', () => {
    const linhas = construirLinhas([pagina([item('Primeiro', 100), item('Segundo', 200)], [traco(150)])]);
    expect(linhas.map((l) => l.texto)).toEqual(['Primeiro', MARCADOR_DIVISOR, 'Segundo']);
    expect(linhas[1]).toMatchObject({ y: 150, x: 60, pagina: 1, coluna: null, banda: 'central' });
  });
  it('aplica 55% da largura útil, ignorando 54%, cabeçalho e rodapé', () => {
    const itens = [item('Primeiro', 100, 60, 200), item('Segundo', 200, 60, 200)];
    expect(construirLinhas([pagina(itens, [traco(150, 60, 170)])]).filter((l) => l.texto === MARCADOR_DIVISOR)).toHaveLength(1);
    expect(construirLinhas([pagina(itens, [traco(150, 60, 168), traco(40, 60, 260), traco(760, 60, 260)])])
      .map((l) => l.texto)).toEqual(['Primeiro', 'Segundo']);
  });
  it('insere por coluna e um traço de largura total vale para ambas', () => {
    const itens = Array.from({ length: 5 }, (_, i) => [item(`E${i}`, 100 + i * 40), item(`D${i}`, 100 + i * 40, 360)]).flat();
    const linhas = construirLinhas([pagina(itens, [traco(150, 60, 540)])]);
    expect(linhas.filter((l) => l.texto === MARCADOR_DIVISOR).map((l) => l.coluna)).toEqual([0, 1]);
    expect(linhas.map((l) => l.texto)).toEqual(['E0', 'E1', MARCADOR_DIVISOR, 'E2', 'E3', 'E4', 'D0', 'D1', MARCADOR_DIVISOR, 'D2', 'D3', 'D4']);
    const direita = construirLinhas([pagina(itens, [traco(150, 360, 540)])]);
    expect(direita.filter((l) => l.texto === MARCADOR_DIVISOR).map((l) => l.coluna)).toEqual([1]);
  });
  it('trata transições largas/estreitas e nunca emite marcadores consecutivos', () => {
    const itens = [item('Título largo', 80, 40, 520), ...Array.from({ length: 5 }, (_, i) =>
      [item(`E${i}`, 140 + i * 30), item(`D${i}`, 140 + i * 30, 360)]).flat(), item('Fim largo', 330, 40, 520)];
    const base = construirLinhas([pagina(itens, [])]);
    const linhas = construirLinhas([pagina(itens, [traco(110, 40, 560), traco(111, 40, 560), traco(300, 40, 560)])]);
    expect(linhas.filter((l) => l.texto !== MARCADOR_DIVISOR)).toEqual(base);
    // Na virada da coluna, os marcadores contíguos são coalescidos.
    expect(linhas.filter((l) => l.texto === MARCADOR_DIVISOR).map((l) => l.y)).toEqual([110, 300, 300]);
    for (const y of [110, 300]) {
      expect(construirLinhas([pagina(itens, [traco(y, 40, 560)])])
        .filter((l) => l.texto === MARCADOR_DIVISOR).map((l) => l.coluna)).toEqual([0, 1]);
    }
    expect(linhas.some((l, i) => l.texto === MARCADOR_DIVISOR && linhas[i + 1]?.texto === MARCADOR_DIVISOR)).toBe(false);
  });
  it('não funde texto solto após questão completa, mas reconhece próxima letra, gabarito e comentário', () => {
    const r = parseQuestoes(linhasDeTexto(`Questão 1\nEscolha a conduta adequada.\nA) Conduta A\nB) Conduta B\n${MARCADOR_DIVISOR}\nTexto de outra seção\nC) Conduta C\nGabarito: C\nComentário: Justificativa clínica\n${MARCADOR_DIVISOR}\nTexto que não é comentário\nQuestão 2\nDescreva outra conduta.`));
    const q = r.questoes[0];
    expect(q?.alternativas.map((a) => a.texto)).toEqual(['Conduta A', 'Conduta B', 'Conduta C']);
    expect(q?.enunciado).toBe('Escolha a conduta adequada.');
    expect(q?.resposta).toBe('C');
    expect(q?.explicacao).toBe('Justificativa clínica');
    expect(JSON.stringify(r)).not.toContain(MARCADOR_DIVISOR);
  });
  it('preserva tabelas e texto de enunciado quando ainda não há duas alternativas', () => {
    const r = parseQuestoes(linhasDeTexto(`Questão 1\nAnalise a tabela clínica:\n${MARCADOR_DIVISOR}\nPressão: 120 mmHg\n${MARCADOR_DIVISOR}\nEscolha a melhor conduta.\nA) Primeira\n${MARCADOR_DIVISOR}\nContinuação preservada\nB) Segunda`));
    expect(r.questoes[0]?.enunciado).toContain('Pressão: 120 mmHg');
    expect(r.questoes[0]?.enunciado).toContain('Continuação preservada');
    expect(JSON.stringify(r)).not.toContain(MARCADOR_DIVISOR);
  });
  it('fecha itens VF e não contamina casos compartilhados nem lookahead de gabarito', () => {
    const r = parseQuestoes(linhasDeTexto(`Para responder às questões 1 a 2: Caso clínico.\n${MARCADOR_DIVISOR}\nPaciente estável.\nQuestão 1\nJulgue as afirmações:\n( ) Afirmação um\n( ) Afirmação dois\n${MARCADOR_DIVISOR}\nTexto externo\nGabarito: V-F\nQuestão 2\nEscolha a conduta.\nA) Primeira\nB) Segunda\nGABARITO\n${Array(8).fill(MARCADOR_DIVISOR).join('\n')}\n02-B\n03-A`));
    expect(r.questoes[0]?.alternativas.map((a) => a.texto)).toEqual(['Afirmação um', 'Afirmação dois']);
    expect(r.questoes[1]?.resposta).toBe('B');
    expect(r.casos[0]?.texto).toContain('Paciente estável.');
    expect(JSON.stringify(r)).not.toContain(MARCADOR_DIVISOR);
  });
  it('ignora marcadores na janela de 40 linhas ao aceitar salto de numeração', () => {
    const r = parseQuestoes(linhasDeTexto(`Questão 1\nEscolha a conduta.\nA) Primeira\nB) Segunda\n3. Escolha outra conduta.\n${Array(42).fill(MARCADOR_DIVISOR).join('\n')}\nA) Nova primeira\nB) Nova segunda`));
    expect(r.questoes.map((q) => q.numero)).toEqual([1, 3]);
  });
});

describe('OCR local', () => {
  it('converte bbox a escala 1, usando y1 como linha de base e ignorando vazios', () => {
    expect(converterLinhasOcr([{ paragraphs: [{ lines: [
      { text: ' Texto ', bbox: { x0: 20, y0: 40, x1: 220, y1: 80 } },
      { text: ' ', bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } },
    ] }] }], 2, 3)).toEqual([{ str: 'Texto', x: 10, y: 40, w: 100, h: 20, pagina: 3 }]);
    expect(converterLinhasOcr(null, 2, 1)).toEqual([]);
  });
  it('reconhece páginas e libera canvas, página, documento e worker', async () => {
    const paginas = await executarOcrPdf(arquivo(), { onProgresso: vi.fn() });
    expect(paginas[0]).toMatchObject({ numero: 1, largura: 600, altura: 800, linhasGraficas: [] });
    expect(mocks.recognize).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), {}, { blocks: true });
    const canvas = mocks.recognize.mock.calls[0]?.[0] as HTMLCanvasElement;
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    expect(mocks.cleanup).toHaveBeenCalledOnce();
    expect(mocks.destroy).toHaveBeenCalledOnce();
    expect(mocks.terminate).toHaveBeenCalledOnce();
  });
  it('cancela recognize mesmo quando ele nunca resolve após terminate', async () => {
    mocks.recognize.mockReturnValue(new Promise(() => {}));
    const controle = new AbortController();
    const promise = executarOcrPdf(arquivo(), { onProgresso: vi.fn(), signal: controle.signal });
    const rejeicao = expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(mocks.recognize).toHaveBeenCalledOnce());
    controle.abort();
    await rejeicao;
    expect(mocks.terminate).toHaveBeenCalledOnce();
    expect(mocks.destroy).toHaveBeenCalledOnce();
    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });
  it('cancela durante download do idioma e termina o worker que chega depois', async () => {
    const criacao = pendente<{ recognize: typeof mocks.recognize; terminate: typeof mocks.terminate }>();
    mocks.createWorker.mockReturnValue(criacao.promise);
    const controle = new AbortController();
    const promise = executarOcrPdf(arquivo(), { onProgresso: vi.fn(), signal: controle.signal });
    const rejeicao = expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(mocks.createWorker).toHaveBeenCalledOnce());
    controle.abort();
    await rejeicao;
    expect(mocks.terminate).not.toHaveBeenCalled();
    criacao.resolver({ recognize: mocks.recognize, terminate: mocks.terminate });
    await vi.waitFor(() => expect(mocks.terminate).toHaveBeenCalledOnce());
    expect(mocks.recognize).not.toHaveBeenCalled();
  });
  it("renderiza somente as páginas selecionadas e conserva os números físicos", async () => {
    mocks.doc.numPages = 4;
    const progresso = vi.fn();
    const paginas = await executarOcrPdf(arquivo(), { paginas: [4, 2, 2], onProgresso: progresso });
    expect(mocks.doc.getPage.mock.calls).toEqual([[2], [4]]);
    expect(paginas.map((p) => p.numero)).toEqual([2, 4]);
    expect(progresso).toHaveBeenLastCalledWith(
      expect.objectContaining({
        paginaAtual: 4,
        indicePagina: 2,
        totalPaginas: 2,
        progresso: 1,
      }),
    );
  });
  it('um signal já cancelado não inicia workers', async () => {
    const controle = new AbortController();
    controle.abort();
    await expect(executarOcrPdf(arquivo(), { onProgresso: vi.fn(), signal: controle.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(mocks.createWorker).not.toHaveBeenCalled();
  });
  it("guarda o PDF, mas mantém as questões e não guarda OCR incompleto ao cancelar", async () => {
    const loteId = await importarPdf();
    expect(useStore.getState().lotesPdf?.[0].nomeArquivo).toBe("escaneado.pdf");
    const anteriores = useStore.getState().questoes;
    useStore.setState({ questoes: montarQuestoes(parseQuestoes(linhasDeTexto('Questão 1\nDescreva a conduta anterior.')).questoes, useStore.getState().config) });
    const salvas = useStore.getState().questoes;
    mocks.recognize.mockReturnValue(new Promise(() => {}));
    const execucao = fazerOcr(loteId);
    await vi.waitFor(() => expect(mocks.recognize).toHaveBeenCalledOnce());
    useStore.getState().cancelarOcr();
    await execucao;
    expect(anteriores).toHaveLength(0);
    expect(useStore.getState().questoes).toBe(salvas);
    expect(useStore.getState().erro).toBeNull();
    expect(useStore.getState().lotesPdf?.[0].paginasOcr).toEqual([]);
    expect(useStore.getState().ocrProgresso).toBeNull();
    expect(mocks.guardarArquivo).toHaveBeenCalledOnce();
    mocks.recognize.mockResolvedValue({ data: { blocks: blocos } });
    await fazerOcr(loteId);
    expect(useStore.getState().questoes).toHaveLength(2);
    expect(mocks.guardarArquivo).toHaveBeenCalledTimes(2);
    expect(useStore.getState().questoes[1].fonte).toMatchObject({
      nomeArquivo: "escaneado.pdf",
      metodo: "ocr",
      arquivoId: "a".repeat(64),
      numeroOriginal: 1,
      paginas: { inicio: 1, fim: 1 },
    });
    expect(useStore.getState().lotesPdf?.[0].paginasOcr).toEqual([1]);
    expect(useStore.getState().paginasSemTexto).toEqual([]);
    const persistido = JSON.parse(localStorage.getItem('triagem-caderno') ?? '{}') as { state: Record<string, unknown> };
    expect(persistido.state).not.toHaveProperty('arquivoEscaneado');
    expect(persistido.state).not.toHaveProperty('ocrProgresso');
  });
  it('falha de rede mantém o PDF disponível para nova tentativa', async () => {
    mocks.createWorker.mockRejectedValue(new Error('Network'));
    await fazerOcr(await importarPdf());
    expect(useStore.getState().erro).toContain('conexão');
    expect(useStore.getState().lotesPdf?.[0].nomeArquivo).toBe("escaneado.pdf");
    expect(useStore.getState().processando).toBe(false);
  });
  it('limparTudo cancela execução e ignora seu resultado atrasado', async () => {
    const reconhecimento = pendente<{ data: { blocks: typeof blocos } }>();
    mocks.recognize.mockReturnValue(reconhecimento.promise);
    const execucao = fazerOcr(await importarPdf());
    await vi.waitFor(() => expect(mocks.recognize).toHaveBeenCalledOnce());
    useStore.getState().limparTudo();
    reconhecimento.resolver({ data: { blocks: blocos } });
    await execucao;
    expect(useStore.getState().questoes).toHaveLength(0);
    expect(useStore.getState().lotesPdf).toBeUndefined();
    expect(useStore.getState().erro).toBeNull();
  });
  it('importar cancela OCR anterior sem deixar resultado antigo substituir a nova importação', async () => {
    const reconhecimento = pendente<{ data: { blocks: typeof blocos } }>();
    mocks.recognize.mockReturnValue(reconhecimento.promise);
    const execucao = fazerOcr(await importarPdf());
    await vi.waitFor(() => expect(mocks.recognize).toHaveBeenCalledOnce());
    const file = new File(['texto'], 'novo.txt');
    Object.defineProperty(file, 'text', { value: async () => 'Questão 1\nDescreva a nova conduta.' });
    await useStore.getState().importar(file);
    reconhecimento.resolver({ data: { blocks: blocos } });
    await execucao;
    expect(useStore.getState().arquivoAtual).toBe('novo.txt');
    expect(useStore.getState().questoes[0]?.enunciado).toBe('Descreva a nova conduta.');
    expect(useStore.getState().ocrProgresso).toBeNull();
  });
});