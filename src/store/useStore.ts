import {
  aplicarVinculos,
  correspondeAoAlvo,
  desfazerVinculos,
  type DecisaoGabarito,
} from "../core/gabarito";
import type { GabaritoLido } from "../core/lerGabarito";
import { normalizarVersao } from "../core/fontes";
import { ErroArquivosLocais, guardarArquivo } from "../lib/arquivosLocais";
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
import { PdfEscaneadoError, lerPdf } from '../core/pdf/readPdf';
import { executarOcrPdf } from '../core/pdf/ocrPdf';
import { recalcularAvisos, resolverConflitoArea } from '../core/status';
import {
  CONFIG_PADRAO,
  TODOS_AVISOS,
  type AlvoGabarito,
  type Aviso,
  type Config,
  type Linha,
  type MapeamentoArea,
  type MapeamentoAssunto,
  type Questao,
} from '../types';

interface Estado extends LoteTriagem {
  processando: boolean;
  erro: string | null;
  erroRascunho: string | null;
  erroEscaneado: boolean;
  arquivoEscaneado: File | null;
  ocrProgresso: { ativo: boolean; paginaAtual: number; totalPaginas: number; porcentagem: number } | null;
  executarOcr: (arquivo: File) => Promise<void>;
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
  if (
    (patch.resposta !== undefined && patch.resposta !== q.resposta) ||
    (patch.anulada !== undefined && patch.anulada !== q.anulada) ||
    (patch.tipo !== undefined && patch.tipo !== q.tipo) ||
    (patch.alternativas !== undefined && patch.alternativas !== q.alternativas)
  ) {
    novo = { ...novo, origemGabarito: undefined };
  }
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
let substituirEscaneado = true;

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
      erroEscaneado: false,
      arquivoEscaneado: null,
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
          config: { ...s.config, dicionarioArea: trocarEm(s.config.dicionarioArea, indice, parcial) },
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
            dicionarioAssunto: trocarEm(s.config.dicionarioAssunto, indice, parcial),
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
        set({
          processando: true,
          erro: null,
          erroRascunho: null,
          erroEscaneado: false,
          arquivoEscaneado: null,
        });
        try {
          const extensao = arquivo.name.toLowerCase().split('.').pop() ?? '';
          let linhas: Linha[];
          let semTexto: number[] = [];

          if (extensao === 'pdf') {
            const leitura = await lerPdf(arquivo);
            linhas = construirLinhas(leitura.paginas);
            semTexto = leitura.paginasSemTexto;
          } else if (['md', 'markdown', 'txt'].includes(extensao)) {
            linhas = linhasDeTexto(await arquivo.text());
          } else {
            throw new Error('Formato não suportado. Envie um arquivo PDF, MD ou TXT.');
          }

          const { config } = get();
          if (execucao !== execucaoAtual) return;
          const resultado = parseQuestoes(linhas, {
            saltoMaximo: config.saltoMaximo,
            numeroInicial: config.numeroInicial,
          });
          if (resultado.questoes.length === 0) {
            throw new Error(
              'Nenhuma questão foi detectada. Confira se a numeração segue um padrão como "Questão 1", "1." ou "01)".',
            );
          }

          const arquivoId =
            extensao === "pdf"
              ? await guardarArquivo(arquivo.slice(0, arquivo.size, "application/pdf"))
              : undefined;
          if (execucao !== execucaoAtual) return;
          const novas = montarQuestoes(
            resultado.questoes,
            { ...config, anoPadrao: null },
            {
              loteId: gerarId(),
              nomeArquivo: arquivo.name,
              metodo: arquivoId ? "pdf" : "texto",
              arquivoId,
            },
          );
          set((s) => ({
            questoes: substituir ? novas : [...s.questoes, ...novas],
            ultimaAplicacaoGabarito: substituir ? undefined : s.ultimaAplicacaoGabarito,
            config: substituir ? { ...s.config, anoPadrao: null } : s.config,
            arquivoAtual: arquivo.name,
            paginasSemTexto: semTexto,
            processando: false,
          }));
        } catch (e) {
          if (execucao !== execucaoAtual) return;
          substituirEscaneado = substituir;
          set({
            processando: false,
            erro: e instanceof Error ? e.message : 'Erro desconhecido ao processar o arquivo.',
            erroEscaneado: e instanceof PdfEscaneadoError,
            arquivoEscaneado: e instanceof PdfEscaneadoError ? arquivo : null,
          });
        }
      },

      cancelarOcr: () => {
        if (!controleOcr) return;
        ++execucaoAtual;
        controleOcr.abort();
        controleOcr = null;
        set({ processando: false, ocrProgresso: null });
      },

      executarOcr: async (arquivo) => {
        get().cancelarOcr();
        const execucao = ++execucaoAtual;
        const controle = new AbortController();
        controleOcr = controle;
        const substituir = substituirEscaneado;
        set({ processando: true, erro: null, erroEscaneado: true, arquivoEscaneado: arquivo,
          ocrProgresso: { ativo: true, paginaAtual: 0, totalPaginas: 0, porcentagem: 0 } });
        try {
          const paginas = await executarOcrPdf(arquivo, {
            signal: controle.signal,
            onProgresso: (p) => {
              if (execucao !== execucaoAtual) return;
              set({ ocrProgresso: { ativo: true, paginaAtual: p.paginaAtual, totalPaginas: p.totalPaginas,
                porcentagem: Math.round(Math.min(1, Math.max(0, p.progresso)) * 100) } });
            },
          });
          if (execucao !== execucaoAtual) return;
          const { config } = get();
          const resultado = parseQuestoes(construirLinhas(paginas), {
            saltoMaximo: config.saltoMaximo, numeroInicial: config.numeroInicial,
          });
          if (!resultado.questoes.length) throw new Error('Nenhuma questão foi reconhecida no PDF.');
          const arquivoId = await guardarArquivo(arquivo.slice(0, arquivo.size, "application/pdf"));
          if (execucao !== execucaoAtual) return;
          const novas = montarQuestoes(
            resultado.questoes,
            { ...config, anoPadrao: null },
            {
              loteId: gerarId(),
              nomeArquivo: arquivo.name,
              metodo: "ocr",
              arquivoId,
            },
          );
          set((s) => ({
            questoes: substituir ? novas : [...s.questoes, ...novas],
            ultimaAplicacaoGabarito: substituir ? undefined : s.ultimaAplicacaoGabarito,
            config: substituir ? { ...s.config, anoPadrao: null } : s.config,
            arquivoAtual: arquivo.name,
            paginasSemTexto: [],
            erro: null,
            erroEscaneado: false,
            arquivoEscaneado: null,
          }));
        } catch (e) {
          if (execucao !== execucaoAtual) return;
          if (!(e instanceof DOMException && e.name === 'AbortError')) {
            set({
              erro:
                e instanceof ErroArquivosLocais
                  ? e.message
                  : "Não foi possível reconhecer o PDF. Confira sua conexão para baixar os arquivos do OCR e tente novamente.",
              erroEscaneado: true,
              arquivoEscaneado: arquivo,
            });
          }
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
          const { questoes, arquivoAtual, arquivoEscaneado } = get();
          const emAndamento =
            questoes.length > 0 || arquivoAtual !== null || arquivoEscaneado !== null;
          if (emAndamento && !confirmar()) {
            set({ processando: false });
            return;
          }
          await restaurarRecursos(recursos);
          if (execucao !== execucaoAtual) return;
          set({
            ...lote,
            ultimaAplicacaoGabarito: lote.ultimaAplicacaoGabarito,
            processando: false,
            erro: null,
            erroEscaneado: false,
            arquivoEscaneado: null,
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
          erroEscaneado: false,
          arquivoEscaneado: null,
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
