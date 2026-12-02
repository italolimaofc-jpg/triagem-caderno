import { RX } from "./regex";
import type { Questao, Status } from "../types";

const PRESERVAR: Status[] = ["NUM_DUPLICADO", "FORA_DE_ORDEM", "ANULADA", "DESCARTADA_MANUAL"];

export const ehDescartada = (q: Pick<Questao, "status">) => q.status.some((s) => s.startsWith("DESCARTADA_"));

/** Recalcula status a partir dos campos atuais (usada na montagem e após edição manual). */
export function calcularStatus(
  q: Pick<Questao, "enunciado" | "alternativas" | "resposta" | "status">,
  gabaritoInvalidoBruto = false,
): Status[] {
  const s: Status[] = q.status.filter((x) => PRESERVAR.includes(x));
  if (q.enunciado.trim().length < 15) s.push("DESCARTADA_SEM_ENUNCIADO");
  if (q.alternativas.length < 2) s.push("DESCARTADA_SEM_ALTERNATIVAS");
  else if (q.alternativas.length < 5) s.push("ALT_FALTANDO");
  if (q.alternativas.some((a) => !a.trim())) s.push("DESCARTADA_SEM_ALTERNATIVAS");
  if (RX.refImagem.test(q.enunciado)) s.push("REF_IMAGEM");
  if (gabaritoInvalidoBruto) s.push("GABARITO_INVALIDO");
  if (!q.resposta && !s.includes("ANULADA") && !gabaritoInvalidoBruto) s.push("SEM_GABARITO");
  if (q.resposta && q.resposta.charCodeAt(0) - 64 > q.alternativas.length) s.push("GABARITO_INVALIDO");
  return [...new Set(s)];
}
