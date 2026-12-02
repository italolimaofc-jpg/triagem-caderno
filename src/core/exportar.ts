import { z } from "zod";
import { ehDescartada } from "./status";
import type { Questao, QuestaoExport } from "../types";

export const ExportSchema = z.object({
  tipo: z.literal("fechada"),
  area: z.string().min(1),
  assunto: z.string().min(1),
  instituicao: z.string().nullable(),
  ano: z.number().int().nullable(),
  dificuldade: z.enum(["Fácil", "Média", "Difícil"]),
  enunciado: z.string().min(15),
  alternativas: z.array(z.string().min(1)).min(2).max(5),
  resposta: z.enum(["A", "B", "C", "D", "E"]).nullable(),
  explicacao: z.null(),
});

export function paraExport(qs: Questao[]): QuestaoExport[] {
  return qs.filter((q) => !ehDescartada(q)).map((q) => ({
    tipo: "fechada", area: q.area, assunto: q.assunto || q.area,
    instituicao: q.instituicao, ano: q.ano, dificuldade: q.dificuldade,
    enunciado: q.enunciado, alternativas: q.alternativas,
    resposta: q.resposta, explicacao: null,
  }));
}

export function validarExport(arr: QuestaoExport[]) {
  const erros: { indice: number; mensagem: string }[] = [];
  arr.forEach((q, indice) => {
    const r = ExportSchema.safeParse(q);
    if (!r.success) erros.push({ indice, mensagem: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  });
  return erros;
}
