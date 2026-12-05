import { useEffect, useState } from "react";
import { lerRecursos, paraDataUrl, PNG_EXPORTAVEL } from "../lib/arquivosLocais";
import type { Questao } from "../types";

const SEM_IMAGENS = new Map<string, string>();

export function useImagensRecortes(questoes: Questao[]) {
  const chave = [...new Set(questoes.flatMap((q) => q.recortes?.map((r) => r.arquivoId) ?? []))]
    .sort()
    .join(",");
  const [resultado, setResultado] = useState({ chave: "", imagens: SEM_IMAGENS });
  useEffect(() => {
    if (!chave) return;
    let ativo = true;
    async function carregar() {
      const imagens = new Map<string, string>();
      try {
        const recursos = await lerRecursos(chave.split(","));
        await Promise.all(
          [...recursos].map(async ([id, blob]) => {
            if (blob.type !== "image/png") return;
            try {
              const url = await paraDataUrl(blob);
              if (!PNG_EXPORTAVEL.test(url)) return;
              const imagem = new Image();
              imagem.src = url;
              await imagem.decode();
              imagens.set(id, url);
            } catch {
              // Um recorte ilegível não impede a leitura dos demais.
            }
          }),
        );
      } finally {
        if (ativo) setResultado({ chave, imagens });
      }
    }
    void carregar().catch(() => {});
    return () => {
      ativo = false;
    };
  }, [chave]);
  const carregando = Boolean(chave && resultado.chave !== chave);
  return { carregando, imagens: carregando || !chave ? SEM_IMAGENS : resultado.imagens };
}
