import type { Linha } from "../../types";

export function readMd(texto: string): Linha[] {
  const out: Linha[] = [];
  texto.split(/\r?\n/).forEach((raw, i) => {
    const t0 = raw.trim();
    if (!t0) return;
    const ehTitulo = /^#{1,6}\s/.test(t0);
    const ehNegrito = /^\*\*[^*]+\*\*$/.test(t0);
    let t = t0.replace(/^#{1,6}\s*/, "").replace(/\*\*/g, "");
    if (t.startsWith("|")) t = t.replace(/\|/g, " ").replace(/\s+/g, " ").trim();
    out.push({
      text: t, page: 1, y: -i, x0: 0,
      bold: ehTitulo || ehNegrito,
      segmentos: [t],
      segmentosBold: ehTitulo || ehNegrito ? [t] : [],
    });
  });
  return out;
}
