import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { toast } from "sonner";
import { processarArquivo } from "@/core/processar";
import { calcularStatus } from "@/core/status";
import { areaPorTags } from "@/core/montar";
import type { Config, Questao, Status } from "@/types";

export const CONFIG_PADRAO: Config = {
  areaPadrao: "Geral", dificuldadePadrao: "Média", instituicaoPadrao: null, anoPadrao: null, dicionarioArea: {},
};

export interface ArquivoInfo { nome: string; temGabarito: boolean; total: number }

interface State {
  config: Config;
  questoes: Questao[];
  arquivos: ArquivoInfo[];
  processando: { etapa: string; p?: number; total?: number } | null;
  erro: string | null;
  filtro: Status | "TODAS";
  busca: string;
  indice: number;
  editandoUid: string | null;
  setConfig: (c: Partial<Config>) => void;
  adicionarArquivos: (files: File[]) => Promise<void>;
  atualizarQuestao: (uid: string, patch: Partial<Questao>) => void;
  restaurarQuestao: (uid: string) => void;
  descartarQuestao: (uid: string) => void;
  removerQuestao: (uid: string) => void;
  reaplicarConfig: () => void;
  limparTudo: () => void;
  setFiltro: (f: Status | "TODAS") => void;
  setBusca: (b: string) => void;
  setIndice: (i: number) => void;
  setEditando: (uid: string | null) => void;
  abrirQuestao: (uid: string, editar?: boolean) => void;
}

let avisouCota = false;
const storageSeguro: StateStorage = {
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => {
    try { localStorage.setItem(k, v); } catch {
      if (!avisouCota) { avisouCota = true; toast("Armazenamento cheio: os dados ficam só nesta sessão."); }
    }
  },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* ignora */ } },
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      config: CONFIG_PADRAO,
      questoes: [],
      arquivos: [],
      processando: null,
      erro: null,
      filtro: "TODAS",
      busca: "",
      indice: 0,
      editandoUid: null,

      setConfig: (c) => set((s) => ({ config: { ...s.config, ...c } })),

      adicionarArquivos: async (files) => {
        set({ erro: null });
        for (const file of files) {
          if (!/\.(pdf|md|markdown)$/i.test(file.name)) {
            set({ erro: `Formato não aceito: ${file.name}. Envie PDF ou Markdown.` });
            continue;
          }
          try {
            set({ processando: { etapa: "Preparando" } });
            const r = await processarArquivo(file, get().config, (etapa, p, total) =>
              set({ processando: p !== undefined && total !== undefined ? { etapa, p, total } : { etapa } }),
            );
            set((s) => ({
              questoes: [...s.questoes.filter((q) => q.arquivo !== r.arquivo), ...r.questoes],
              arquivos: [
                ...s.arquivos.filter((a) => a.nome !== r.arquivo),
                { nome: r.arquivo, temGabarito: r.temGabarito, total: r.questoes.length },
              ],
            }));
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            set({ erro: `${file.name}: ${msg}` });
          }
        }
        set({ processando: null });
      },

      atualizarQuestao: (uid, patch) =>
        set((s) => ({
          questoes: s.questoes.map((q) => {
            if (q.uid !== uid) return q;
            const original = q.original ?? {
              enunciado: q.enunciado, alternativas: q.alternativas, resposta: q.resposta,
              area: q.area, assunto: q.assunto, dificuldade: q.dificuldade,
            };
            const nova: Questao = { ...q, ...patch, editada: true, original };
            // resposta editada manualmente substitui ANULADA/inválida
            const base = { ...nova, status: nova.resposta ? nova.status.filter((x) => x !== "ANULADA") : nova.status };
            nova.status = calcularStatus(base);
            return nova;
          }),
        })),

      restaurarQuestao: (uid) =>
        set((s) => ({
          questoes: s.questoes.map((q) => {
            if (q.uid !== uid) return q;
            const { original, ...resto } = q;
            const nova: Questao = { ...resto, ...(original ?? {}), editada: false };
            nova.status = calcularStatus({ ...nova, status: nova.status.filter((x) => x !== "DESCARTADA_MANUAL") });
            return nova;
          }),
        })),

      descartarQuestao: (uid) =>
        set((s) => ({
          questoes: s.questoes.map((q) => {
            if (q.uid !== uid) return q;
            const descartada = q.status.includes("DESCARTADA_MANUAL");
            const status: Status[] = descartada
              ? q.status.filter((x) => x !== "DESCARTADA_MANUAL")
              : [...q.status, "DESCARTADA_MANUAL"];
            return { ...q, status: calcularStatus({ ...q, status }) };
          }),
        })),

      removerQuestao: (uid) => set((s) => ({ questoes: s.questoes.filter((q) => q.uid !== uid) })),

      reaplicarConfig: () =>
        set((s) => ({
          questoes: s.questoes.map((q) =>
            q.editada ? q : {
              ...q,
              area: areaPorTags(q.tags, s.config),
              dificuldade: s.config.dificuldadePadrao,
              instituicao: s.config.instituicaoPadrao,
              ano: s.config.anoPadrao,
            },
          ),
        })),

      limparTudo: () => set({ questoes: [], arquivos: [], erro: null, indice: 0, editandoUid: null, filtro: "TODAS", busca: "" }),
      setFiltro: (filtro) => set({ filtro, indice: 0 }),
      setBusca: (busca) => set({ busca, indice: 0 }),
      setIndice: (indice) => set({ indice }),
      setEditando: (editandoUid) => set({ editandoUid }),
      abrirQuestao: (uid, editar = false) => {
        const i = get().questoes.findIndex((q) => q.uid === uid);
        set({ filtro: "TODAS", busca: "", indice: Math.max(0, i), editandoUid: editar ? uid : null });
      },
    }),
    {
      name: "triagem-caderno",
      storage: createJSONStorage(() => storageSeguro),
      skipHydration: true,
      partialize: (s) => ({ config: s.config, questoes: s.questoes, arquivos: s.arquivos }),
    },
  ),
);

export function filtrarQuestoes(qs: Questao[], filtro: Status | "TODAS", busca: string): Questao[] {
  const b = busca.trim().toLowerCase();
  return qs.filter((q) => {
    if (filtro === "OK" && q.status.length) return false;
    if (filtro !== "TODAS" && filtro !== "OK" && !q.status.includes(filtro)) return false;
    if (b && !(`${q.numero} ${q.enunciado} ${q.alternativas.join(" ")} ${q.tags.join(" ")}`.toLowerCase().includes(b))) return false;
    return true;
  });
}
