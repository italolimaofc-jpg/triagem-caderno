import { MARCA_COMENTARIO, RUIDO, RX } from "./regex";
import type { Linha } from "../types";

export const normaliza = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u00AD\u200B\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    // fontes com ligadura "fi" mal mapeada viram "%": So%a, Insu%ciência, %la
    .replace(/(?<=[A-Za-zÀ-ú])%(?=[a-zà-ú])|(?<![\p{L}\d])%(?=[a-zà-ú])/gu, "fi")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([.,;:?!])/g, "$1")
    .trim();

export function sanitize(lines: Linha[]): Linha[] {
  const out: Linha[] = [];
  for (const l of lines) {
    const t = normaliza(l.text);
    if (!t) continue;
    // PDFs costumam espaçar letras ("po ssui co mentário") e colar o código na mesma linha
    if (RX.comentarioProf.test(t) || RX.comentarioProf.test(t.replace(/\s+/g, " ").replace(/(\S) (?=\S)/g, "$1"))) {
      out.push({ ...l, text: MARCA_COMENTARIO, segmentos: [], segmentosBold: [] });
      const cod = t.match(/(\d(?:\s?\d){8,11})\s*$/);
      if (cod?.[1]) out.push({ ...l, text: cod[1], bold: false, segmentos: [cod[1]], segmentosBold: [] });
      continue;
    }
    if (RUIDO.some((r) => r.test(t))) continue;
    out.push({ ...l, text: t, segmentos: l.segmentos.map(normaliza), segmentosBold: l.segmentosBold.map(normaliza) });
  }
  return out;
}
