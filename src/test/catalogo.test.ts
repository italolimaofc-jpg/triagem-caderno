import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assuntosDaArea, CATALOGO_INICIAL, lerCatalogo, resolverRotulos } from "../core/catalogo";

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("catálogo do Triagem", () => {
  it("reconhece somente aliases cadastrados e respeita a área do assunto", () => {
    const campos = { area: "Pediatria", assunto: "ITU", instituicao: "Unicamp" };
    expect(resolverRotulos(CATALOGO_INICIAL, campos)).toEqual({
      area: "Pediatria",
      assunto: "Infecções do trato urinário (ITU)",
      instituicao: "UNICAMP",
    });
    const outros = { area: "Obstetrícia", assunto: "ITU", instituicao: "ENARE / ENAMED" };
    expect(resolverRotulos(CATALOGO_INICIAL, outros)).toEqual(outros);
    expect(assuntosDaArea(CATALOGO_INICIAL, "Ginecologia")?.map((item) => item.nome)).not.toContain(
      "Infecções do trato urinário (ITU)",
    );
    expect(assuntosDaArea(CATALOGO_INICIAL, "Área livre")).toBeUndefined();
  });

  it("rejeita payload fora do contrato e aliases ambíguos", () => {
    expect(() => lerCatalogo({ ...CATALOGO_INICIAL, versao: 2 })).toThrow();
    expect(() => lerCatalogo({ ...CATALOGO_INICIAL, questoes: [] })).toThrow();
    expect(() =>
      lerCatalogo({
        ...CATALOGO_INICIAL,
        instituicoes: [
          { nome: "Primeira", aliases: ["Comum"] },
          { nome: "Segunda", aliases: ["Comum"] },
        ],
      }),
    ).toThrow();
  });

  it("não troca a base completa pelo catálogo parcial de uma versão antiga do Caderno", async () => {
    const buscar = vi.fn().mockResolvedValue(Response.json({ ...CATALOGO_INICIAL, areas: CATALOGO_INICIAL.areas.slice(0, 2) }));
    vi.stubGlobal("fetch", buscar);
    const { useCatalogo } = await import("../store/useCatalogo");
    await useCatalogo.getState().atualizar();
    expect(useCatalogo.getState()).toMatchObject({ origem: "inicial", catalogo: CATALOGO_INICIAL, falhou: false });
  });

  it("revalida com ETag, conserva cache após falhas e mantém o rascunho intacto", async () => {
    const inicial = await import("../store/useCatalogo");
    const { useStore } = await import("../store/useStore");
    useStore.getState().setConfig({ areaPadrao: "Área livre", instituicaoPadrao: "Unicamp" });
    const rascunhoAntes = localStorage.getItem("triagem-caderno");
    const catalogoRemoto = {
      ...CATALOGO_INICIAL,
      areas: CATALOGO_INICIAL.areas.slice(1),
    };
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(Response.json(catalogoRemoto, { headers: { ETag: '"valido"', 'X-Catalogo-Fonte': 'banco' } }))
      .mockResolvedValueOnce(new Response(null, { status: 304, headers: { "X-Catalogo-Fonte": "banco" } }))
      .mockResolvedValueOnce(Response.json({ ...catalogoRemoto, versao: 2 }))
      .mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", buscar);
    expect(inicial.useCatalogo.getState().catalogo).toEqual(CATALOGO_INICIAL);

    await inicial.useCatalogo.getState().atualizar();
    expect(inicial.useCatalogo.getState().catalogo).toEqual(catalogoRemoto);
    vi.resetModules();
    const { useCatalogo } = await import("../store/useCatalogo");

    const atualizacao = useCatalogo.getState().atualizar();
    expect(useCatalogo.getState()).toMatchObject({ origem: "cache", catalogo: catalogoRemoto });
    await atualizacao;
    expect(buscar.mock.calls[1][1]).toMatchObject({
      headers: { "If-None-Match": '"valido"' },
      credentials: "omit",
    });
    expect(useCatalogo.getState()).toMatchObject({ origem: "caderno", falhou: false });

    await useCatalogo.getState().atualizar();
    expect(useCatalogo.getState()).toMatchObject({ falhou: true, catalogo: catalogoRemoto });
    await useCatalogo.getState().atualizar();
    expect(useCatalogo.getState()).toMatchObject({ falhou: true, catalogo: catalogoRemoto });
    expect(localStorage.getItem("triagem-caderno")).toBe(rascunhoAntes);
  });
});
