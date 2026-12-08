import { z } from "zod";
import {
  guardarRecursos,
  ID_RECURSO,
  idDoRecurso,
  lerRecursos,
  paraDataUrl,
  TIPOS_RECURSO,
} from "../lib/arquivosLocais";
import {
  TODOS_AVISOS,
  type AplicacaoGabarito,
  type Config,
  type LotePdf,
  type Questao,
} from "../types";

export interface LoteTriagem {
  config: Config;
  questoes: Questao[];
  arquivoAtual: string | null;
  paginasSemTexto: number[];
  ultimaAplicacaoGabarito?: AplicacaoGabarito;
  lotesPdf?: LotePdf[];
}

const configSchema = z.object({
  areaPadrao: z.string(),
  assuntoPadrao: z.string(),
  instituicaoPadrao: z.string(),
  anoPadrao: z.number().int().nullable(),
  alternativasEsperadas: z.union([z.literal(4), z.literal(5)]),
  dicionarioArea: z.array(
    z.object({
      tag: z.string(),
      area: z.string(),
      prioridade: z.enum(["especifica", "normal"]),
      origem: z.literal("catalogo").optional(),
    }),
  ),
  dicionarioAssunto: z.array(z.object({ tag: z.string(), assunto: z.string(), area: z.string().optional(), origem: z.literal("catalogo").optional() })),
  seguirCatalogo: z.boolean().optional(),
  catalogoAssuntos: z.array(z.string()),
  saltoMaximo: z.number().int().positive(),
  numeroInicial: z.number().int().positive().nullable(),
});

const recursoId = z.string().regex(ID_RECURSO);
const pagina = z.number().int().positive();
const alvoGabarito = z.object({ loteId: z.string().min(1), versao: z.string().min(1) });
const origemGabarito = alvoGabarito.extend({
  operacaoId: z.string().min(1),
  arquivo: z.string(),
  linha: pagina,
  pagina: pagina.optional(),
});
const estadoResposta = z.object({ resposta: z.string(), anulada: z.boolean().optional() });
const aplicacaoGabarito = z.object({
  id: z.string().min(1),
  arquivo: z.string(),
  alvo: alvoGabarito,
  alteracoes: z.array(
    z.object({
      questaoId: z.string().min(1),
      numero: z.number().int().positive(),
      antes: estadoResposta.extend({ origemGabarito: origemGabarito.optional() }),
      depois: estadoResposta,
    }),
  ),
});
const questaoSchema = z.object({
  id: z.string().min(1),
  numero: z.number().int().min(1).max(9999).nullable(),
  tipo: z.enum(["fechada", "certo_errado", "vf", "discursiva"]),
  area: z.string(),
  assunto: z.string(),
  instituicao: z.string(),
  ano: z.number().nullable(),
  dificuldade: z.enum(["", "facil", "media", "dificil"]),
  enunciado: z.string(),
  alternativas: z.array(z.object({ letra: z.string(), texto: z.string() })),
  resposta: z.string(),
  explicacao: z.string(),
  tags: z.array(z.string()).optional(),
  avisos: z.array(z.enum(TODOS_AVISOS)),
  areasCandidatas: z.array(z.string()),
  casoCompartilhado: z.boolean(),
  anulada: z.boolean().optional(),
  figuraIndispensavel: z.boolean().optional(),
  origemGabarito: origemGabarito.optional(),
  extracaoRevisada: z.boolean().optional(),
  fonte: z
    .object({
      loteId: z.string().min(1),
      nomeArquivo: z.string(),
      numeroOriginal: z.number().int().positive(),
      versao: z.string().min(1).optional(),
      metodo: z.enum(["pdf", "ocr", "texto", "misto", "markdown"]),
      arquivoId: recursoId.optional(),
      paginas: z
        .object({
          inicio: pagina,
          fim: pagina,
          inicioCaso: pagina.optional(),
          figura: pagina.optional(),
        })
        .refine(
          ({ inicio, fim, inicioCaso, figura }) =>
            fim >= inicio &&
            (inicioCaso === undefined || inicioCaso <= inicio) &&
            (figura === undefined || (figura >= (inicioCaso ?? inicio) && figura <= fim)),
        )
        .optional(),
    })
    .optional(),
  recortes: z.array(z.object({ arquivoId: recursoId, pagina })).optional(),
});

const FORMATO = "triagem-caderno/rascunho";
const VERSAO = 4;
const recursosSchema = z.array(
  z.object({
    id: recursoId,
    tipo: z.enum(TIPOS_RECURSO),
    dados: z.string(),
  }),
);
type Recursos = z.infer<typeof recursosSchema>;
const rascunhoSchema = z.object({
  formato: z.literal(FORMATO),
  versao: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(VERSAO)]),
  recursos: recursosSchema.optional(),
  lote: z.object({
    config: configSchema,
    questoes: z.array(questaoSchema),
    arquivoAtual: z.string().nullable(),
    paginasSemTexto: z.array(z.number().int().positive()),
    ultimaAplicacaoGabarito: aplicacaoGabarito.optional(),
    lotesPdf: z
      .array(
        z.object({
          loteId: z.string().min(1),
          arquivoId: recursoId,
          nomeArquivo: z.string(),
          totalPaginas: pagina,
          paginasSuspeitas: z.array(pagina),
          paginasOcr: z.array(pagina),
          paginasMarkdown: z.array(pagina),
          numerosConhecidos: z.array(pagina),
          dadosId: recursoId.optional(),
          substituirAoImportar: z.boolean().optional(),
        }),
      )
      .optional(),
  }),
});

export function serializarRascunho(
  {
    config,
    questoes,
    arquivoAtual,
    paginasSemTexto,
    ultimaAplicacaoGabarito,
    lotesPdf,
  }: LoteTriagem,
  recursos: Recursos = [],
): string {
  return JSON.stringify(
    {
      formato: FORMATO,
      versao: VERSAO,
      lote: { config, questoes, arquivoAtual, paginasSemTexto, ultimaAplicacaoGabarito, lotesPdf },
      recursos,
    },
    null,
    2,
  );
}

function idsDoLote(lote: LoteTriagem): Set<string> {
  const ids = new Set<string>();
  for (const pdf of lote.lotesPdf ?? []) {
    ids.add(pdf.arquivoId);
    if (pdf.dadosId) ids.add(pdf.dadosId);
  }
  for (const q of lote.questoes) {
    if (q.fonte?.arquivoId) ids.add(q.fonte.arquivoId);
    for (const r of q.recortes ?? []) ids.add(r.arquivoId);
  }
  return ids;
}

export async function exportarRascunho(lote: LoteTriagem): Promise<string> {
  const arquivos = await lerRecursos(idsDoLote(lote));
  const recursos = await Promise.all(
    [...arquivos].map(async ([id, blob]) => ({
      id,
      tipo: z.enum(TIPOS_RECURSO).parse(blob.type),
      dados: (await paraDataUrl(blob)).split(",", 2)[1],
    })),
  );
  return serializarRascunho(lote, recursos);
}

export function lerRascunho(texto: string) {
  const r = rascunhoSchema.safeParse(JSON.parse(texto));
  if (!r.success) throw new Error("Rascunho inválido ou em versão incompatível.");
  const { lote, recursos = [] } = r.data;
  if (new Set(lote.questoes.map((q) => q.id)).size !== lote.questoes.length) {
    throw new Error("O rascunho contém identificadores de questões repetidos.");
  }
  const ids = idsDoLote(lote);
  if (
    new Set(recursos.map((r) => r.id)).size !== recursos.length ||
    recursos.some(({ id }) => !ids.has(id))
  ) {
    throw new Error("O rascunho contém arquivos repetidos ou sem vínculo com o lote.");
  }
  return { lote, recursos };
}

export async function restaurarRecursos(recursos: Recursos): Promise<void> {
  const arquivos = await Promise.all(
    recursos.map(async ({ id, tipo, dados }) => {
      const bytes = Uint8Array.from(atob(dados), (caractere) => caractere.charCodeAt(0));
      const blob = new Blob([bytes], { type: tipo });
      if ((await idDoRecurso(blob)) !== id)
        throw new Error("Um arquivo do rascunho está corrompido.");
      return { id, blob };
    }),
  );
  await guardarRecursos(arquivos);
}
