import { describe, expect, it } from "vitest";
import { avaliarExportacao, paginaDaPendencia, prepararExportacao } from "../core/exportacao";
import { montarQuestoes } from "../core/montar";
import { parseQuestoes } from "../core/parser/parseQuestoes";
import { linhasDeTexto } from "../core/pdf/buildLines";
import { lerRascunho, serializarRascunho } from "../core/rascunho";
import { calcularAuditoria } from "../core/status";
import { CONFIG_PADRAO, type Questao, type TipoQuestao } from "../types";

const arquivoId = "a".repeat(64);
const figura =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lT0AAAAASUVORK5CYII=";

function montarOrigem() {
  const linhas = linhasDeTexto(
    "Para responder às questões 1 a 2\nObserve a figura abaixo na página inicial.\nQuestão 1\nDescreva o traçado.\nObserve a figura ao lado na continuação.\nQuestão 2\nDescreva a segunda seção.",
  ).map((linha, i) => ({ ...linha, pagina: [1, 1, 2, 2, 3, 4, 4][i] }));
  return montarQuestoes(parseQuestoes(linhas).questoes, CONFIG_PADRAO, {
    loteId: "lote-a",
    nomeArquivo: "origem.pdf",
    metodo: "pdf",
    arquivoId,
  });
}

function formatarQuestao(q: Questao, tipo: TipoQuestao): Questao {
  return {
    ...q,
    tipo,
    area: "Geografia",
    enunciado: "Observe a figura abaixo e responda à questão.",
    alternativas:
      tipo === "fechada" || tipo === "vf"
        ? ["A", "B", "C", "D"].map((letra) => ({ letra, texto: `Proposição ${letra}.` }))
        : [],
    resposta: { fechada: "B", certo_errado: "C", vf: "V-F-V-F", discursiva: "Espelho sintético." }[
      tipo
    ],
    recortes: [{ arquivoId: "b".repeat(64), pagina: 2 }],
  };
}

describe("fonte e recortes", () => {
  it("guarda o intervalo próprio e a página do caso compartilhado", () => {
    const [primeira, segunda] = montarOrigem();
    expect(primeira.fonte).toMatchObject({
      loteId: "lote-a",
      numeroOriginal: 1,
      paginas: { inicio: 2, fim: 3, inicioCaso: 1, figura: 3 },
    });
    expect(segunda.fonte).toMatchObject({
      loteId: "lote-a",
      numeroOriginal: 2,
      paginas: { inicio: 4, fim: 4, inicioCaso: 1, figura: 1 },
    });
    expect(paginaDaPendencia(primeira)).toBe(3);
    expect(paginaDaPendencia(segunda)).toBe(1);
  });

  it("audita numerações de fontes independentes sem juntar provas com números iguais", () => {
    const [q] = montarOrigem();
    const outra = { ...q, id: "outra", fonte: { ...q.fonte!, loteId: "lote-b" } };
    expect(calcularAuditoria([q, outra])).toMatchObject({
      duplicadas: [],
      gaps: [],
      intervalo: "2 lotes com numeração própria",
    });
    expect(calcularAuditoria([q, { ...outra, numero: 10 }]).gaps).toEqual([]);
    expect(calcularAuditoria([q, { ...q, id: "repetida" }]).duplicadas).toEqual([1]);
  });

  it("exporta PNG válidos e avisa sobre anexos que não serão incluídos", () => {
    const [q] = montarOrigem();
    const tipos = ["fechada", "certo_errado", "vf", "discursiva"] as const;
    const lote = tipos.map((tipo) => formatarQuestao(q, tipo));
    const recortes = new Map([["b".repeat(64), figura]]);
    const { avaliacoes, contagem, json } = prepararExportacao(lote, 4, recortes);
    expect(contagem).toEqual({ pronta: 4, revisar: 0, bloqueada: 0 });
    expect(JSON.parse(json).map(({ imagens }: { imagens: string[] }) => imagens)).toEqual([
      [figura],
      [figura],
      [figura],
      undefined,
    ]);
    expect(avaliacoes[3].avisosImagem[0]).toContain("não leva os recortes de discursivas");
    expect(avaliarExportacao(lote[0], 4)).toMatchObject({
      status: "pronta",
      avisosImagem: [expect.stringMatching(/recortes indisponíveis/)],
    });
    const parcial = {
      ...lote[0],
      recortes: [...lote[0].recortes!, { arquivoId, pagina: 3 }],
    };
    expect(
      avaliarExportacao(parcial, 4, new Map([...recortes, [arquivoId, "inválido"]])),
    ).toMatchObject({
      status: "pronta",
      questao: { imagens: [figura] },
      avisosImagem: [expect.stringMatching(/recortes indisponíveis/)],
    });
    expect(avaliarExportacao({ ...lote[0], recortes: [] }, 4)).toMatchObject({
      status: "pronta",
      avisosImagem: [expect.stringMatching(/Figura indispensável/)],
    });
  });

  it("reabre o formato anterior e mantém referências de origem e recortes no atual", () => {
    const [q] = montarOrigem();
    const lote = {
      config: CONFIG_PADRAO,
      questoes: [formatarQuestao(q, "vf")],
      arquivoAtual: "origem.pdf",
      paginasSemTexto: [],
    };
    const texto = serializarRascunho(lote);
    expect(lerRascunho(texto).lote).toEqual(JSON.parse(JSON.stringify(lote)));
    const antigo = JSON.parse(texto);
    antigo.versao = 2;
    expect(lerRascunho(JSON.stringify(antigo)).lote.questoes[0].fonte).toEqual(
      JSON.parse(JSON.stringify(q.fonte)),
    );
    antigo.versao = 1;
    delete antigo.recursos;
    delete antigo.lote.questoes[0].fonte;
    delete antigo.lote.questoes[0].recortes;
    expect(lerRascunho(JSON.stringify(antigo)).lote.questoes[0].resposta).toBe("V-F-V-F");
  });
});
