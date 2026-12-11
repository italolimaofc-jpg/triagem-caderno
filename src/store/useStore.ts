import {
  aplicarVinculos,
  correspondeAoAlvo,
  desfazerVinculos,
  type DecisaoGabarito,
} from "../core/gabarito";
import type { GabaritoLido } from "../core/lerGabarito";
import { normalizarVersao } from "../core/fontes";
import { guardarArquivo, lerRecursos } from "../lib/arquivosLocais";
import { useCatalogo } from "./useCatalogo";
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { prepararEdicaoLote, type EdicaoLote } from "../core/edicaoLote";
import { lerRascunho, restaurarRecursos, type LoteTriagem } from "../core/rascunho";
import {
  aplicarAssuntoPadraoEm,
  gerarId,
  montarQuestoes,
  reclassificarAreas,
} from "../core/montar";
import { parseQuestoes } from '../core/parser/parseQuestoes';
import { construirLinhas, linhasDeTexto } from '../core/pdf/buildLines';
import { lerPdf } from "../core/pdf/readPdf";
import {
  dadosIniciais,
  extrairLotePdf,
  integrarReprocessamento,
  lerDadosPdf,
  lerMarkdownPorPagina,
  listarPdfs,
  mesclarPaginas,
  selecionarPaginas,
  substituirPaginas,
  textoDasPaginas,
} from "../core/pdf/reprocessar";
import { executarOcrPdf } from '../core/pdf/ocrPdf';
import { recalcularAvisos, resolverConflitoArea } from '../core/status';
import {
  CONFIG_PADRAO,
  TODOS_AVISOS,
  type AlvoGabarito,
  type Aviso,
  type Config,
  type LotePdf,
  type MapeamentoArea,
  type MapeamentoAssunto,
  type Questao,
} from '../types';

type OperacaoPdf =
  { tipo: "ocr"; paginas: number[] } | { tipo: "markdown"; paginas: number[]; texto: string };

interface Estado extends LoteTriagem {
  processando: boolean;
  erro: string | null;
  erroRascunho: string | null;
  ocrProgresso: {
    paginaAtual: number;
    indicePagina: number;
    totalPaginas: number;
    porcentagem: number;
  } | null;
  avisoPdf: string | null;
  prepararPdf: (loteId: string) => Promise<void>;
  reprocessarPdf: (loteId: string, operacao: OperacaoPdf) => Promise<void>;
  prepararTrechosPdf: (loteId: string, paginas: number[]) => Promise<string>;
  cancelarOcr: () => void;

  setConfig: (parcial: Partial<Config>) => void;
  restaurarConfigPadrao: () => void;

  adicionarMapeamentoArea: (m: MapeamentoArea) => void;
  atualizarMapeamentoArea: (indice: number, parcial: Partial<MapeamentoArea>) => void;
  removerMapeamentoArea: (indice: number) => void;

  adicionarMapeamentoAssunto: (m: MapeamentoAssunto) => void;
  atualizarMapeamentoAssunto: (indice: number, parcial: Partial<MapeamentoAssunto>) => void;
  removerMapeamentoAssunto: (indice: number) => void;

  importar: (arquivo: File, substituir?: boolean) => Promise<void>;

  reabrirRascunho: (arquivo: File, confirmar: () => boolean) => Promise<void>;
  anexarRecorte: (id: string, pagina: number, blob: Blob) => Promise<void>;
  removerRecorte: (id: string, pagina: number, arquivoId: string) => void;
  definirVersaoDoLote: (alvo: AlvoGabarito, novaVersao: string) => void;
  aplicarGabarito: (
    alvo: AlvoGabarito,
    gabarito: GabaritoLido,
    decisoes: DecisaoGabarito[],
  ) => { aplicadas: number; desatualizadas: number };
  desfazerGabarito: () => { restauradas: number; preservadas: number };
  aplicarEdicaoLote: (edicao: EdicaoLote, sobrescrever: boolean, ids?: Set<string>) => void;
  atualizarQuestao: (id: string, patch: Partial<Questao>) => void;
  atualizarQuestoes: (ids: string[], patch: Partial<Questao>) => void;
  removerQuestoes: (ids: string[]) => void;
  resolverConflito: (id: string, area: string) => void;
  removerAviso: (id: string, aviso: Aviso) => void;
  aplicarAssuntoPadrao: (ids?: string[], sobrescrever?: boolean) => void;
  reaplicarDicionarioArea: () => void;
  limparTudo: () => void;
}

/** Aplica um patch; se a área mudar numa questão em conflito, o conflito é resolvido. */
function aplicarPatch(q: Questao, patch: Partial<Questao>, alternativasEsperadas: number): Questao {
  let novo: Questao = { ...q, ...patch };
  const mudouResposta =
    (patch.resposta !== undefined && patch.resposta !== q.resposta) ||
    (patch.anulada !== undefined && patch.anulada !== q.anulada) ||
    (patch.tipo !== undefined && patch.tipo !== q.tipo) ||
    (patch.alternativas !== undefined && patch.alternativas !== q.alternativas);
  const mudouTexto =
    (patch.enunciado !== undefined && patch.enunciado !== q.enunciado) ||
    (patch.explicacao !== undefined && patch.explicacao !== q.explicacao);
  if (mudouResposta) novo.origemGabarito = undefined;
  if (mudouResposta || mudouTexto) novo.extracaoRevisada = true;
  if (patch.area !== undefined && q.avisos.includes('CONFLITO_AREA')) {
    novo = resolverConflitoArea(novo, patch.area, alternativasEsperadas);
  }
  return recalcularAvisos(novo, alternativasEsperadas);
}

const trocarEm = <T,>(lista: T[], indice: number, parcial: Partial<T>): T[] =>
  lista.map((item, i) => (i === indice ? { ...item, ...parcial } : item));

// Recursos transitórios: criados apenas por ações, nunca persistidos ou durante SSR.
let controleOcr: AbortController | null = null;
let execucaoAtual = 0;
function lotePdf(estado: LoteTriagem, loteId: string) {
  return listarPdfs(estado.lotesPdf, estado.questoes).find((lote) => lote.loteId === loteId);
}

async function carregarPdf(lote: LotePdf, signal?: AbortSignal) {
  const arquivos = await lerRecursos(
    lote.dadosId ? [lote.arquivoId, lote.dadosId] : [lote.arquivoId],
  );
  const arquivo = arquivos.get(lote.arquivoId);
  if (!arquivo || arquivo.type !== "application/pdf")
    throw new Error("O PDF de origem está indisponível neste navegador.");
  const trabalho = lote.dadosId ? arquivos.get(lote.dadosId) : undefined;
  if (lote.dadosId && trabalho?.type !== "application/json") {
    throw new Error("As páginas processadas deste lote estão indisponíveis.");
  }
  const resultado = await lerPdf(arquivo, undefined, { aceitarSemTexto: true, signal });
  const dados = trabalho ? lerDadosPdf(await trabalho.text()) : dadosIniciais();
  return { arquivo, nativas: resultado.paginas, suspeitas: resultado.paginasSemTexto, dados };
}

export const useStore = create<Estado>()(
  persist(
    (set, get) => ({
      config: CONFIG_PADRAO,
      questoes: [],
      arquivoAtual: null,
      paginasSemTexto: [],
      processando: false,
      erro: null,
      erroRascunho: null,
      avisoPdf: null,
      ocrProgresso: null,

      setConfig: (parcial) => set((s) => {
        const config: Config = { ...s.config, ...parcial };
        if (config.alternativasEsperadas === s.config.alternativasEsperadas) return { config };
        return { config, questoes: s.questoes.map((q) => recalcularAvisos(q, config.alternativasEsperadas)) };
      }),
      restaurarConfigPadrao: () => set((s) => ({
        config: CONFIG_PADRAO,
        questoes: s.questoes.map((q) => recalcularAvisos(q, CONFIG_PADRAO.alternativasEsperadas)),
      })),

      adicionarMapeamentoArea: (m) =>
        set((s) => ({ config: { ...s.config, dicionarioArea: [...s.config.dicionarioArea, m] } })),
      atualizarMapeamentoArea: (indice, parcial) =>
        set((s) => ({
          config: { ...s.config, dicionarioArea: trocarEm(s.config.dicionarioArea, indice, { ...parcial, origem: undefined }) },
        })),
      removerMapeamentoArea: (indice) =>
        set((s) => ({
          config: {
            ...s.config,
            dicionarioArea: s.config.dicionarioArea.filter((_, i) => i !== indice),
          },
        })),

      adicionarMapeamentoAssunto: (m) =>
        set((s) => ({
          config: { ...s.config, dicionarioAssunto: [...s.config.dicionarioAssunto, m] },
        })),
      atualizarMapeamentoAssunto: (indice, parcial) =>
        set((s) => ({
          config: {
            ...s.config,
            dicionarioAssunto: trocarEm(s.config.dicionarioAssunto, indice, { ...parcial, origem: undefined }),
          },
        })),
      removerMapeamentoAssunto: (indice) =>
        set((s) => ({
          config: {
            ...s.config,
            dicionarioAssunto: s.config.dicionarioAssunto.filter((_, i) => i !== indice),
          },
        })),

      importar: async (arquivo, substituir = true) => {
        get().cancelarOcr();
        const execucao = ++execucaoAtual;
        set({ processando: true, erro: null, erroRascunho: null, avisoPdf: null });
        try {
          const extensao = arquivo.name.toLowerCase().split(".").at(-1) ?? "";
          let novas: Questao[];
          let pdf: LotePdf | undefined;
          if (extensao === "pdf") {
            const leitura = await lerPdf(arquivo, undefined, { aceitarSemTexto: true });
            if (execucao !== execucaoAtual) return;
            const arquivoId = await guardarArquivo(
              arquivo.slice(0, arquivo.size, "application/pdf"),
            );
            if (execucao !== execucaoAtual) return;
            pdf = {
              loteId: gerarId(),
              arquivoId,
              nomeArquivo: arquivo.name,
              totalPaginas: leitura.paginas.length,
              paginasSuspeitas: leitura.paginasSemTexto,
              paginasOcr: [],
              paginasMarkdown: [],
              numerosConhecidos: [],
            };
            const resultado = extrairLotePdf(leitura.paginas, dadosIniciais(), pdf, get().config);
            novas = resultado.questoes;
            pdf.numerosConhecidos = novas.map((q) => q.fonte!.numeroOriginal);
            if (!novas.length) {
              const pendente = { ...pdf, substituirAoImportar: substituir };
              set((s) => ({
                lotesPdf:
                  substituir && !s.questoes.length ? [pendente] : [...(s.lotesPdf ?? []), pendente],
                processando: false,
                avisoPdf:
                  "PDF guardado. Selecione páginas para o OCR para tentar encontrar as questões.",
              }));
              return;
            }
          } else if (["md", "markdown", "txt"].includes(extensao)) {
            const markdown = extensao === "md" || extensao === "markdown";
            const linhas = linhasDeTexto(await arquivo.text(), markdown);
            if (execucao !== execucaoAtual) return;
            const { config } = get();
            const resultado = parseQuestoes(linhas, {
              saltoMaximo: config.saltoMaximo,
              numeroInicial: config.numeroInicial,
              reconhecerMetadadosMarkdown: markdown,
            });
            novas = montarQuestoes(
              resultado.questoes,
              { ...config, anoPadrao: null },
              {
                loteId: gerarId(),
                nomeArquivo: arquivo.name,
                metodo: "texto",
              },
            );
            if (!novas.length)
              throw new Error('Nenhuma questão detectada. Confira a numeração, como "Questão 1".');
          } else {
            throw new Error("Formato não suportado. Envie PDF, MD ou TXT.");
          }
          const loteAtual = pdf;
          set((s) => ({
            questoes: substituir ? novas : [...s.questoes, ...novas],
            lotesPdf: loteAtual
              ? [...(substituir ? [] : (s.lotesPdf ?? [])), loteAtual]
              : substituir
                ? undefined
                : s.lotesPdf,
            ultimaAplicacaoGabarito: substituir ? undefined : s.ultimaAplicacaoGabarito,
            config: substituir ? { ...s.config, anoPadrao: null } : s.config,
            arquivoAtual: arquivo.name,
            paginasSemTexto: loteAtual?.paginasSuspeitas ?? [],
            processando: false,
          }));
        } catch (e) {
          if (execucao !== execucaoAtual) return;
          set({
            processando: false,
            erro: e instanceof Error ? e.message : "Erro ao processar o arquivo.",
          });
        }
      },

      cancelarOcr: () => {
        if (!controleOcr) return;
        ++execucaoAtual;
        controleOcr.abort();
        controleOcr = null;
        set({
          processando: false,
          ocrProgresso: null,
          avisoPdf: "OCR cancelado. Você pode tentar novamente.",
        });
      },

      prepararPdf: async (loteId) => {
        if (get().processando) return;
        const lote = lotePdf(get(), loteId);
        if (!lote || lote.totalPaginas) return;
        const execucao = ++execucaoAtual;
        set({ processando: true, erro: null });
        try {
          const { nativas, suspeitas } = await carregarPdf(lote);
          if (execucao !== execucaoAtual) return;
          set((s) => ({
            lotesPdf: [
              ...(s.lotesPdf ?? []),
              { ...lote, totalPaginas: nativas.length, paginasSuspeitas: suspeitas },
            ],
            processando: false,
          }));
        } catch (e) {
          if (execucao === execucaoAtual)
            set({
              processando: false,
              erro: e instanceof Error ? e.message : "Erro ao abrir o PDF.",
            });
        }
      },

      prepararTrechosPdf: async (loteId, numeros) => {
        const lote = lotePdf(get(), loteId);
        if (!lote) throw new Error("Selecione o PDF de origem.");
        const { nativas, dados } = await carregarPdf(lote);
        const selecionadas = selecionarPaginas(numeros.join(","), nativas.length);
        return textoDasPaginas(construirLinhas(mesclarPaginas(nativas, dados.ocr)), selecionadas);
      },

      reprocessarPdf: async (loteId, operacao) => {
        if (get().processando) return;
        const lote = lotePdf(get(), loteId);
        if (!lote || !operacao.paginas.length) return;
        const execucao = ++execucaoAtual;
        const controle = new AbortController();
        if (operacao.tipo === "ocr") controleOcr = controle;
        let porcentagem = 0;
        set({
          processando: true,
          erro: null,
          avisoPdf: null,
          ocrProgresso:
            operacao.tipo === "ocr"
              ? {
                  paginaAtual: 0,
                  indicePagina: 0,
                  totalPaginas: operacao.paginas.length,
                  porcentagem: 0,
                }
              : null,
        });
        try {
          const { arquivo, nativas, dados } = await carregarPdf(lote, controle.signal);
          if (execucao !== execucaoAtual) return;
          const selecionadas = selecionarPaginas(operacao.paginas.join(","), nativas.length);
          if (operacao.tipo === "ocr") {
            const reconhecidas = await executarOcrPdf(arquivo, {
              paginas: selecionadas,
              signal: controle.signal,
              onProgresso: (p) => {
                if (execucao !== execucaoAtual) return;
                if (p.indicePagina && p.totalPaginas) {
                  const avanco =
                    (p.indicePagina - 1 + Math.min(1, Math.max(0, p.progresso))) / p.totalPaginas;
                  porcentagem = Math.max(porcentagem, Math.round(100 * avanco));
                }
                set({
                  ocrProgresso: {
                    paginaAtual: p.paginaAtual,
                    indicePagina: p.indicePagina,
                    totalPaginas: selecionadas.length,
                    porcentagem,
                  },
                });
              },
            }).catch((erro: unknown) => {
              if (controle.signal.aborted) throw erro;
              throw new Error(
                "Não foi possível reconhecer as páginas. Confira a conexão para baixar os recursos do OCR ou tente novamente.",
              );
            });
            dados.ocr = substituirPaginas(
              dados.ocr,
              reconhecidas.filter((p) => p.itens.length > 0),
            );
          } else {
            const linhas = construirLinhas(mesclarPaginas(nativas, dados.ocr));
            const markdown = lerMarkdownPorPagina(operacao.texto, selecionadas, linhas);
            dados.markdown = substituirPaginas(dados.markdown, markdown);
          }
          if (execucao !== execucaoAtual) return;
          const config = get().config;
          const lidas = extrairLotePdf(nativas, dados, lote, config);
          const dadosId = await guardarArquivo(
            new Blob([JSON.stringify(dados)], { type: "application/json" }),
          );
          if (execucao !== execucaoAtual) return;
          set((s) => {
            const substituir = lote.substituirAoImportar && lidas.questoes.length > 0;
            const resultado = integrarReprocessamento(
              substituir ? [] : s.questoes,
              lidas.questoes,
              lote,
              s.config.alternativasEsperadas,
            );
            const atualizado: LotePdf = {
              ...lote,
              dadosId,
              totalPaginas: nativas.length,
              paginasSuspeitas: lidas.suspeitas,
              paginasOcr: dados.ocr.map((p) => p.numero),
              paginasMarkdown: dados.markdown.map((p) => p.numero),
              numerosConhecidos: resultado.numerosConhecidos,
              substituirAoImportar: !lidas.questoes.length ? lote.substituirAoImportar : undefined,
            };
            const anteriores = s.lotesPdf ?? [];
            const lotesPdf = substituir
              ? [atualizado]
              : anteriores.some((pdf) => pdf.loteId === loteId)
                ? anteriores.map((pdf) => (pdf.loteId === loteId ? atualizado : pdf))
                : [...anteriores, atualizado];
            return {
              questoes: resultado.questoes,
              lotesPdf,
              ultimaAplicacaoGabarito: substituir ? undefined : s.ultimaAplicacaoGabarito,
              config: substituir ? { ...s.config, anoPadrao: null } : s.config,
              arquivoAtual: lidas.questoes.length ? lote.nomeArquivo : s.arquivoAtual,
              paginasSemTexto: lidas.questoes.length ? lidas.suspeitas : s.paginasSemTexto,
              avisoPdf: lidas.questoes.length
                ? `Reprocessamento concluído. ${resultado.acrescentadas} questão(ões) acrescentada(s).`
                : "As páginas foram guardadas, mas o texto ainda não permitiu extrair questões.",
            };
          });
        } catch (e) {
          if (execucao !== execucaoAtual) return;
          set({ erro: e instanceof Error ? e.message : "Erro ao reprocessar o PDF." });
        } finally {
          if (execucao === execucaoAtual) {
            controleOcr = null;
            set({ processando: false, ocrProgresso: null });
          }
        }
      },

      reabrirRascunho: async (arquivo, confirmar) => {
        if (get().processando) return;
        const execucao = ++execucaoAtual;
        set({ processando: true, erroRascunho: null });
        try {
          const { lote, recursos } = lerRascunho(await arquivo.text());
          if (execucao !== execucaoAtual) return;
          const { questoes, arquivoAtual, lotesPdf } = get();
          const emAndamento =
            questoes.length > 0 || arquivoAtual !== null || !!lotesPdf?.length;
          if (emAndamento && !confirmar()) {
            set({ processando: false });
            return;
          }
          await restaurarRecursos(recursos);
          if (execucao !== execucaoAtual) return;
          set({
            ...lote,
            ultimaAplicacaoGabarito: lote.ultimaAplicacaoGabarito,
            lotesPdf: lote.lotesPdf,
            avisoPdf: null,
            processando: false,
            erro: null,
          });
        } catch (e) {
          if (execucao !== execucaoAtual) return;
          set({
            processando: false,
            erroRascunho:
              e instanceof SyntaxError
                ? "Arquivo JSON inválido."
                : e instanceof Error
                  ? e.message
                  : "Não foi possível abrir o rascunho.",
          });
        }
      },

      anexarRecorte: async (id, pagina, blob) => {
        const arquivoId = await guardarArquivo(blob);
        set((s) => ({
          questoes: s.questoes.map((q) => {
            if (
              q.id !== id ||
              q.recortes?.some((r) => r.arquivoId === arquivoId && r.pagina === pagina)
            )
              return q;
            return { ...q, recortes: [...(q.recortes ?? []), { arquivoId, pagina }] };
          }),
        }));
      },

      removerRecorte: (id, pagina, arquivoId) =>
        set((s) => ({
          questoes: s.questoes.map((q) =>
            q.id === id
              ? {
                  ...q,
                  recortes: q.recortes?.filter(
                    (r) => r.arquivoId !== arquivoId || r.pagina !== pagina,
                  ),
                }
              : q,
          ),
        })),

      definirVersaoDoLote: (alvo, novaVersao) => {
        const versao = normalizarVersao(novaVersao);
        if (!versao || alvo.versao === versao) return;
        set((s) => ({
          questoes: s.questoes.map((q) =>
            q.fonte && correspondeAoAlvo(q, alvo) ? { ...q, fonte: { ...q.fonte, versao } } : q,
          ),
        }));
      },

      aplicarGabarito: (alvo, gabarito, decisoes) => {
        const estado = get();
        if (estado.processando) return { aplicadas: 0, desatualizadas: decisoes.length };
        const resultado = aplicarVinculos(
          estado.questoes,
          alvo,
          gabarito,
          decisoes,
          gerarId(),
          estado.config.alternativasEsperadas,
        );
        const aplicadas = resultado.aplicacao.alteracoes.length;
        if (aplicadas) {
          set({ questoes: resultado.questoes, ultimaAplicacaoGabarito: resultado.aplicacao });
        }
        return { aplicadas, desatualizadas: resultado.desatualizadas };
      },

      desfazerGabarito: () => {
        const estado = get();
        if (estado.processando || !estado.ultimaAplicacaoGabarito)
          return { restauradas: 0, preservadas: 0 };
        const { questoes, restauradas, preservadas } = desfazerVinculos(
          estado.questoes,
          estado.ultimaAplicacaoGabarito,
          estado.config.alternativasEsperadas,
        );
        set({ questoes, ultimaAplicacaoGabarito: undefined });
        return { restauradas, preservadas };
      },

      aplicarEdicaoLote: (edicao, sobrescrever, ids) =>
        set((s) => {
          const { catalogo } = useCatalogo.getState();
          const alteracoes = prepararEdicaoLote(catalogo, s.questoes, edicao, sobrescrever, ids);
          return {
            questoes: s.questoes.map((q) => {
              const patch = alteracoes.get(q.id);
              return patch ? aplicarPatch(q, patch, s.config.alternativasEsperadas) : q;
            }),
          };
        }),

      atualizarQuestao: (id, patch) =>
        set((s) => ({ questoes: s.questoes.map((q) => (q.id === id ? aplicarPatch(q, patch, s.config.alternativasEsperadas) : q)) })),

      atualizarQuestoes: (ids, patch) => {
        const alvo = new Set(ids);
        set((s) => ({ questoes: s.questoes.map((q) => (alvo.has(q.id) ? aplicarPatch(q, patch, s.config.alternativasEsperadas) : q)) }));
      },

      removerQuestoes: (ids) => {
        const alvo = new Set(ids);
        set((s) => ({ questoes: s.questoes.filter((q) => !alvo.has(q.id)) }));
      },

      resolverConflito: (id, area) =>
        set((s) => ({
          questoes: s.questoes.map((q) => (q.id === id ? resolverConflitoArea(q, area, s.config.alternativasEsperadas) : q)),
        })),

      removerAviso: (id, aviso) =>
        set((s) => ({
          questoes: s.questoes.map((q) =>
            q.id === id ? { ...q, avisos: q.avisos.filter((a) => a !== aviso) } : q,
          ),
        })),

      aplicarAssuntoPadrao: (ids, sobrescrever = false) =>
        set((s) => ({ questoes: aplicarAssuntoPadraoEm(s.questoes, s.config, ids, sobrescrever) })),

      reaplicarDicionarioArea: () =>
        set((s) => ({ questoes: reclassificarAreas(s.questoes, s.config) })),

      limparTudo: () => {
        get().cancelarOcr();
        ++execucaoAtual;
        set((s) => ({
          config: { ...s.config, anoPadrao: null },
          questoes: [],
          ultimaAplicacaoGabarito: undefined,
          arquivoAtual: null,
          paginasSemTexto: [],
          erro: null,
          erroRascunho: null,
          avisoPdf: null,
          lotesPdf: undefined,
          processando: false,
          ocrProgresso: null,
        }));
      },
    }),
    {
      name: 'triagem-caderno',
      version: 3,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): LoteTriagem => ({
        config: s.config,
        questoes: s.questoes,
        arquivoAtual: s.arquivoAtual,
        paginasSemTexto: s.paginasSemTexto,
        ultimaAplicacaoGabarito: s.ultimaAplicacaoGabarito,
        lotesPdf: s.lotesPdf,
      }),
      migrate: (persistido, versao) => {
        const e = (persistido ?? {}) as Partial<LoteTriagem>;
        if (versao < 2) {
          const cfg = (e.config ?? {}) as Partial<Config>;
          const dicionarioArea = (cfg.dicionarioArea ?? CONFIG_PADRAO.dicionarioArea).map((m) => ({
            ...m,
            prioridade: m.prioridade ?? ('normal' as const),
          }));
          e.config = { ...CONFIG_PADRAO, ...cfg, dicionarioArea };
          e.questoes = (e.questoes ?? []).map((q) => ({
            ...q,
            avisos: Array.isArray(q.avisos) ? q.avisos.filter((a) => TODOS_AVISOS.includes(a)) : [],
            areasCandidatas: Array.isArray(q.areasCandidatas) ? q.areasCandidatas : [],
            casoCompartilhado: q.casoCompartilhado ?? false,
            numero: q.numero ?? null,
          }));
        }
        if (versao < 3) {
          const esperadas = e.config?.alternativasEsperadas ?? CONFIG_PADRAO.alternativasEsperadas;
          e.questoes = (e.questoes ?? []).map((q) => recalcularAvisos(q, esperadas));
        }
        return e as LoteTriagem;
      },
      merge: (persistido, atual) => {
        const p = (persistido ?? {}) as Partial<LoteTriagem>;
        return { ...atual, ...p, config: { ...atual.config, ...(p.config ?? {}) } };
      },
    },
  ),
);
