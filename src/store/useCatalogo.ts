import { create } from "zustand";
import { CATALOGO_INICIAL, lerCatalogo, type Catalogo } from "../core/catalogo";

const URL_CATALOGO =
  import.meta.env["VITE_CADERNO_CATALOGO_URL"] || "https://cadernomq.lovable.app/api/catalogo";
const CHAVE = "triagem-caderno/catalogo-oficial";

interface Cache {
  catalogo: Catalogo;
  etag: string | null;
}

function lerEtag(valor: unknown): string | null {
  return typeof valor === "string" && /^(?:W\/)?"[\x21\x23-\x7e]+"$/.test(valor) ? valor : null;
}

function lerCache(): Cache | null {
  try {
    const valor = localStorage.getItem(CHAVE);
    if (!valor) return null;
    const cache = JSON.parse(valor);
    if (cache.url !== URL_CATALOGO) return null;
    return { catalogo: lerCatalogo(cache.catalogo), etag: lerEtag(cache.etag) };
  } catch {
    return null;
  }
}

interface EstadoCatalogo {
  catalogo: Catalogo;
  origem: "inicial" | "cache" | "caderno";
  atualizando: boolean;
  falhou: boolean;
  atualizar: () => Promise<void>;
}

export const useCatalogo = create<EstadoCatalogo>((set, get) => {
  let cache: Cache | null = null;
  let carregado = false;

  return {
    catalogo: CATALOGO_INICIAL,
    origem: "inicial",
    atualizando: false,
    falhou: false,
    atualizar: async () => {
      if (get().atualizando) return;
      if (!carregado) {
        carregado = true;
        cache = lerCache();
        if (cache) set({ catalogo: cache.catalogo, origem: "cache" });
      }
      set({ atualizando: true, falhou: false });

      try {
        const resposta = await fetch(URL_CATALOGO, {
          headers: cache?.etag ? { "If-None-Match": cache.etag } : undefined,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        const fonte = resposta.headers.get("X-Catalogo-Fonte");
        const reserva = fonte !== "banco";
        if (resposta.status === 304 && cache?.etag) {
          set({ origem: reserva ? "cache" : "caderno" });
          return;
        }
        if (!resposta.ok) throw new Error("Catálogo indisponível.");
        const catalogo = lerCatalogo(await resposta.json());
        // The older endpoint serves a curated seed, not the complete bank taxonomy.
        // Do not downgrade an updated Triagem while the Caderno deploy is catching up.
        if (fonte === null) return;
        if (reserva && cache) {
          set({ origem: "cache" });
          return;
        }
        cache = { catalogo, etag: lerEtag(resposta.headers.get("ETag")) };
        set({ catalogo, origem: reserva ? "cache" : "caderno" });
        try {
          localStorage.setItem(CHAVE, JSON.stringify({ url: URL_CATALOGO, ...cache }));
        } catch {
          // O catálogo válido continua disponível nesta sessão.
        }
      } catch {
        set({ falhou: true });
      } finally {
        set({ atualizando: false });
      }
    },
  };
});
