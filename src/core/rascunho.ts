import { z } from "zod";
import { TODOS_AVISOS, type Config, type Questao } from "../types";

export interface LoteTriagem {
  config: Config;
  questoes: Questao[];
  arquivoAtual: string | null;
  paginasSemTexto: number[];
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
    }),
  ),
  dicionarioAssunto: z.array(z.object({ tag: z.string(), assunto: z.string() })),
  catalogoAssuntos: z.array(z.string()),
  saltoMaximo: z.number().int().positive(),
  numeroInicial: z.number().int().positive().nullable(),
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
  avisos: z.array(z.enum(TODOS_AVISOS)),
  areasCandidatas: z.array(z.string()),
  casoCompartilhado: z.boolean(),
  anulada: z.boolean().optional(),
  figuraIndispensavel: z.boolean().optional(),
});

const FORMATO = "triagem-caderno/rascunho";
const VERSAO = 1;
const rascunhoSchema = z.object({
  formato: z.literal(FORMATO),
  versao: z.literal(VERSAO),
  lote: z.object({
    config: configSchema,
    questoes: z.array(questaoSchema),
    arquivoAtual: z.string().nullable(),
    paginasSemTexto: z.array(z.number().int().positive()),
  }),
});

export function serializarRascunho({
  config,
  questoes,
  arquivoAtual,
  paginasSemTexto,
}: LoteTriagem): string {
  return JSON.stringify(
    {
      formato: FORMATO,
      versao: VERSAO,
      lote: { config, questoes, arquivoAtual, paginasSemTexto },
    },
    null,
    2,
  );
}

export function lerRascunho(texto: string): LoteTriagem {
  const r = rascunhoSchema.safeParse(JSON.parse(texto));
  if (!r.success) throw new Error("Rascunho inválido ou em versão incompatível.");
  const { lote } = r.data;
  if (new Set(lote.questoes.map((q) => q.id)).size !== lote.questoes.length) {
    throw new Error("O rascunho contém identificadores de questões repetidos.");
  }
  return lote;
}
