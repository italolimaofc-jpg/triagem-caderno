import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Item } from "../../types";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPdf(file: File, onProgress?: (p: number, total: number) => void): Promise<Item[]> {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out: Item[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const it of tc.items as any[]) {
      if (typeof it.str !== "string" || !it.str.trim()) continue;
      const x = Number(it.transform[4]);
      const y = Number(it.transform[5]);
      const fam = (tc.styles[it.fontName]?.fontFamily ?? "") + " " + (it.fontName ?? "");
      out.push({
        str: it.str, x, y, w: Number(it.width), h: Number(it.height), page: p,
        bold: /bold|black|heavy|semibold|demi/i.test(fam),
      });
    }
    onProgress?.(p, pdf.numPages);
    await new Promise((r) => setTimeout(r));
  }
  return out;
}
