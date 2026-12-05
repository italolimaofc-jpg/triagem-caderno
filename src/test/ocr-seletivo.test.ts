import { describe, expect, it } from "vitest";
import { construirLinhas } from "../core/pdf/buildLines";
import {
  dadosIniciais,
  extrairLotePdf,
  integrarReprocessamento,
  lerMarkdownPorPagina,
  lerDadosPdf,
  mesclarPaginas,
  selecionarPaginas,
  textoDasPaginas,
} from "../core/pdf/reprocessar";
import { avaliarExportacao } from "../core/exportacao";
import { lerRascunho, serializarRascunho } from "../core/rascunho";
import { CONFIG_PADRAO, type LotePdf, type PaginaLida } from "../types";

function pagina(numero: number, ...textos: string[]): PaginaLida {
  return {
    numero,
    largura: 600,
    altura: 800,
    itens: textos.map((str, i) => ({
      str,
      x: 45,
      y: 150 + i * 26,
      h: 14,
      w: str.length * 7,
      pagina: numero,
    })),
  };
}

const arquivoId = "a".repeat(64);
const lote: LotePdf = {
  loteId: "prova",
  arquivoId,
  nomeArquivo: "prova.pdf",
  totalPaginas: 3,
  paginasSuspeitas: [2],
  paginasOcr: [],
  paginasMarkdown: [],
  numerosConhecidos: [],
};
const config = { ...CONFIG_PADRAO, areaPadrao: "Geografia" };
const p1 = pagina(1, "Questão 1", "Explique a função das legendas de um mapa.");
const p2 = pagina(2, "Questão 2", "Explique como localizar a capital no mapa.");
const p3 = pagina(3, "Questão 3", "Descreva como comparar escalas cartográficas.");

describe("OCR seletivo", () => {
  it("aceita seleções desordenadas dentro do PDF e mantém as outras páginas nativas", () => {
    expect(selecionarPaginas("3, 1-2, 2", 3)).toEqual([1, 2, 3]);
    expect(() => selecionarPaginas("0, 5-9", 3)).toThrow();
    expect(() => selecionarPaginas("1-100000000", 3)).toThrow();
    const resultado = mesclarPaginas([p3, pagina(2), p1], [p2, pagina(1)]);
    expect(resultado).toEqual([p1, p2, p3]);
    expect(resultado[0]).toBe(p1);
    expect(resultado[2]).toBe(p3);
  });

  it("recupera a questão em ordem e mantém IDs, anotações, gabaritos e remoções em novas tentativas", () => {
    const nativas = [p1, pagina(2), p3];
    const inicial = extrairLotePdf(nativas, dadosIniciais(), lote, config);
    expect(inicial.suspeitas).toEqual([2]);
    const revisada = {
      ...inicial.questoes[0],
      extracaoRevisada: true,
      enunciado: "Edição manual preservada.",
      resposta: "Resposta revista.",
      assunto: "Mapas",
    };
    const nova = extrairLotePdf(nativas, { ocr: [p2], markdown: [] }, lote, config);
    const anterior = { ...lote, numerosConhecidos: [1, 3] };
    const qualificada = { ...inicial.questoes[1], extracaoRevisada: true };
    const comLacuna = integrarReprocessamento([revisada, qualificada], nova.questoes, anterior, 5);
    expect(qualificada.avisos).toContain("GAP_NUMERACAO");
    expect(comLacuna.questoes[2].avisos).not.toContain("GAP_NUMERACAO");
    expect(comLacuna.questoes[2].id).toBe(qualificada.id);
    const resultado = integrarReprocessamento([revisada], nova.questoes, anterior, 5);
    expect(resultado.questoes.map((q) => q.numero)).toEqual([1, 2]);
    expect(resultado.questoes[0]).toBe(revisada);
    expect(resultado.questoes[1].fonte).toMatchObject({ metodo: "ocr", paginas: { inicio: 2 } });
    expect(nova.suspeitas).toEqual([]);
    const repetido = integrarReprocessamento(
      resultado.questoes,
      nova.questoes,
      { ...lote, numerosConhecidos: resultado.numerosConhecidos },
      5,
    );
    expect(repetido.acrescentadas).toBe(0);
    expect(repetido.questoes.map((q) => q.id)).toEqual(resultado.questoes.map((q) => q.id));
  });
  it("conserva anexos, versões e respostas de gabarito ao reconhecer novamente a fonte", () => {
    const base = extrairLotePdf([p1, p2, p3], dadosIniciais(), lote, config).questoes;
    const comGabarito = {
      ...base[0],
      resposta: "Resposta do gabarito.",
      origemGabarito: {
        loteId: lote.loteId,
        versao: "B",
        operacaoId: "op",
        arquivo: "chave.txt",
        linha: 1,
      },
      fonte: { ...base[0].fonte!, versao: "B" },
    };
    const comRecorte = { ...base[1], recortes: [{ arquivoId: "b".repeat(64), pagina: 2 }] };
    const semRegistroDeEdicao = { ...base[2], extracaoRevisada: undefined };
    const novas = base.map((q) => ({
      ...q,
      enunciado: "O OCR produziu outro texto para esta questão.",
    }));
    const atuais = [comGabarito, comRecorte, semRegistroDeEdicao];
    expect(integrarReprocessamento(atuais, novas, lote, 5).questoes).toEqual(atuais);
  });
});

describe("Markdown por página", () => {
  it("prepara somente o trecho escolhido e rejeita página trocada, fora de ordem ou texto inventado", () => {
    const linhas = construirLinhas([p1, p2, p3]);
    const trecho = textoDasPaginas(linhas, [2]);
    expect(trecho).toContain("<!-- página 2 -->");
    expect(trecho).not.toContain("Questão 1");
    expect(() => lerMarkdownPorPagina(trecho, [3], linhas)).toThrow();
    expect(() =>
      lerMarkdownPorPagina(trecho + "\nA) Alternativa inventada", [2], linhas),
    ).toThrow();
    expect(() => lerMarkdownPorPagina(trecho + "\nGabarito: A", [2], linhas)).toThrow();
    expect(lerMarkdownPorPagina(trecho + "\nGabarito: [SEM GABARITO]", [2], linhas)[0].numero).toBe(
      2,
    );
  });

  it("marca trechos ilegíveis para revisão e nunca cria resposta só do Markdown", () => {
    const markdown = [
      {
        numero: 2,
        texto: "Questão 2\nExplique como localizar a capital no mapa. [ILEGÍVEL]\nGabarito: A",
      },
    ];
    const resultado = extrairLotePdf([p1, p2, p3], { ocr: [], markdown }, lote, config);
    expect(resultado.questoes[1]).toMatchObject({ resposta: "", fonte: { metodo: "markdown" } });
    expect(resultado.questoes[1].avisos).toContain("TRECHO_ILEGIVEL");
    expect(avaliarExportacao(resultado.questoes[1], 5).status).not.toBe("pronta");
    const vazio = extrairLotePdf(
      [pagina(2)],
      {
        ocr: [],
        markdown: [{ numero: 2, texto: "[ILEGÍVEL]\nGabarito: [SEM GABARITO]" }],
      },
      lote,
      config,
    );
    expect(vazio.suspeitas).toEqual([2]);
    expect(lerDadosPdf(JSON.stringify({ ocr: [p2], markdown }))).toMatchObject({ markdown });
  });

  it("inclui no rascunho referências às páginas processadas e conserva o formato anterior", () => {
    const questoes = extrairLotePdf([p1, p2, p3], dadosIniciais(), lote, config).questoes;
    const dadosId = "b".repeat(64);
    const sessao = {
      config,
      questoes,
      arquivoAtual: "prova.pdf",
      paginasSemTexto: [],
      lotesPdf: [{ ...lote, dadosId }],
    };
    const novo = serializarRascunho(sessao, [
      { id: dadosId, tipo: "application/json", dados: "e30=" },
    ]);
    expect(lerRascunho(novo).lote.lotesPdf?.[0].dadosId).toBe(dadosId);
    const antigo = JSON.parse(novo);
    antigo.versao = 3;
    delete antigo.lote.lotesPdf;
    antigo.recursos = [];
    expect(lerRascunho(JSON.stringify(antigo)).lote.questoes).toHaveLength(3);
  });
});
