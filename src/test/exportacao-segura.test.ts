import { beforeEach, describe, expect, it, vi } from "vitest";
import { avaliarExportacao, prepararExportacao } from "../core/exportacao";
import { montarQuestoes } from "../core/montar";
import { parseQuestoes } from "../core/parser/parseQuestoes";
import { linhasDeTexto } from "../core/pdf/buildLines";
import { lerRascunho, serializarRascunho } from "../core/rascunho";
import { useStore } from "../store/useStore";
import { CONFIG_PADRAO, type Questao } from "../types";

const fechada: Questao = {
  id: "q1",
  numero: 1,
  tipo: "fechada",
  area: "Geografia",
  assunto: "",
  instituicao: "",
  ano: null,
  dificuldade: "",
  enunciado: "Qual é a capital do Brasil?",
  alternativas: ["Natal", "Brasília", "Palmas", "Cuiabá"].map((texto, i) => ({
    letra: String.fromCharCode(65 + i),
    texto,
  })),
  resposta: "B",
  explicacao: "",
  avisos: [],
  areasCandidatas: [],
  casoCompartilhado: false,
};
const ce: Questao = {
  ...fechada,
  id: "q2",
  tipo: "certo_errado",
  alternativas: [],
  enunciado: "Brasília é a capital do Brasil.",
  resposta: "C",
};
const vf: Questao = { ...fechada, id: "q3", tipo: "vf", resposta: "F-V-F-F" };
const discursiva: Questao = {
  ...fechada,
  id: "q4",
  tipo: "discursiva",
  alternativas: [],
  resposta: "Brasília é a sede dos três poderes federais.",
  explicacao: "Exemplo de comentário editorial.",
};

const arquivo = (name: string, texto: string) => ({ name, text: async () => texto }) as File;

beforeEach(() => {
  localStorage.clear();
  useStore.setState({
    config: { ...CONFIG_PADRAO, alternativasEsperadas: 4 },
    questoes: [],
    arquivoAtual: null,
    paginasSemTexto: [],
    processando: false,
    erro: null,
  });
});

describe("Exportação segura", () => {
  it("exporta os quatro tipos de um lote misto e explica os motivos de exclusão", () => {
    const semEspelho = { ...discursiva, resposta: "  " };
    const semGabarito = { ...fechada, resposta: "" };
    const invalida = { ...fechada, resposta: "E" };
    const anulada = { ...ce, anulada: true };
    const comFigura = {
      ...fechada,
      enunciado: "Observe a figura abaixo. Qual é a capital do Brasil?",
    };
    const lote = [
      fechada,
      ce,
      vf,
      discursiva,
      semEspelho,
      semGabarito,
      invalida,
      anulada,
      comFigura,
    ];
    const { avaliacoes, contagem, json } = prepararExportacao(lote, 4);

    expect(contagem).toEqual({ pronta: 5, revisar: 2, bloqueada: 2 });
    expect(avaliacoes[4]).toMatchObject({
      compatibilidade: { compativel: true },
      motivos: ["Sem espelho da discursiva."],
    });
    expect(avaliacoes[5]).toMatchObject({
      compatibilidade: { compativel: true },
      motivos: ["Sem gabarito"],
    });
    expect(avaliacoes[6].compatibilidade.compativel).toBe(false);
    expect(avaliacoes[7].motivos).toContain("Questão anulada.");
    expect(avaliacoes[8]).toMatchObject({
      status: "pronta",
      avisosImagem: ["Figura indispensável sem anexo. Adicione a imagem no Caderno."],
    });
    expect(JSON.parse(json).map((q: Questao) => q.tipo)).toEqual([
      "fechada",
      "certo_errado",
      "vf",
      "discursiva",
      "fechada",
    ]);
    expect(JSON.parse(json)[4]).not.toHaveProperty("imagens");
    expect(JSON.parse(json)[3]).toMatchObject({
      resposta: discursiva.resposta,
      resposta_modelo: discursiva.resposta,
      explicacao: discursiva.explicacao,
    });
  });

  it("avisa sobre enunciado curto sem tirar a questão válida do JSON", () => {
    const curta = { ...fechada, enunciado: "Qual capital?" };
    const { avaliacoes, json } = prepararExportacao(
      [
        curta,
        { ...curta, enunciado: "   " },
        { ...curta, resposta: "" },
        { ...curta, alternativas: curta.alternativas.slice(0, 3) },
        { ...curta, enunciado: "[ILEGÍVEL]" },
      ],
      4,
    );

    expect(avaliacoes.map(({ status }) => status)).toEqual([
      "pronta", "bloqueada", "revisar", "revisar", "revisar",
    ]);
    expect(avaliacoes[0]).toMatchObject({
      enunciadoCurto: true,
      motivos: ["Enunciado muito curto"],
    });
    expect(JSON.parse(json)).toMatchObject([{ enunciado: curta.enunciado, resposta: "B" }]);
  });

  it("valida C/E, alternativas e a sequência de V/F, inclusive a perda de tipo no Caderno", () => {
    expect(avaliarExportacao({ ...ce, resposta: "F" }, 4).status).toBe("revisar");
    expect(avaliarExportacao({ ...vf, resposta: "F-V" }, 4).compatibilidade.compativel).toBe(false);
    expect(
      avaliarExportacao({ ...vf, resposta: "F-V-F", alternativas: vf.alternativas.slice(0, 3) }, 4)
        .compatibilidade.compativel,
    ).toBe(false);
    expect(
      avaliarExportacao(
        {
          ...fechada,
          alternativas: [...fechada.alternativas.slice(0, 3), { letra: "B", texto: "Duplicada" }],
        },
        4,
      ).status,
    ).toBe("revisar");
  });

  it("preserva anulação vinda do gabarito e considera figura em caso compartilhado", () => {
    const texto =
      "Questão 1\nQual é a capital do Brasil?\nA) Natal\nB) Brasília\nC) Palmas\nD) Cuiabá\n" +
      "Questão 2\nJulgue a afirmação sobre o território brasileiro.\nGabarito oficial\n1 - ANULADA 2 - E";
    const { questoes } = parseQuestoes(linhasDeTexto(texto));
    expect(questoes[0]).toMatchObject({ anulada: true, resposta: "" });
    expect(avaliarExportacao(montarQuestoes(questoes, CONFIG_PADRAO)[0], 4).status).toBe(
      "bloqueada",
    );
    expect(
      avaliarExportacao(
        {
          ...fechada,
          casoCompartilhado: true,
          enunciado:
            "[Caso compartilhado]\n\nObserve a figura ao lado.\n\nQual é a capital do Brasil?",
        },
        4,
      ),
    ).toMatchObject({ status: "pronta", avisosImagem: [expect.stringContaining("Figura")] });
  });

  it("exporta questões com [IMAGEM] vindas de Markdown, mas não ignora gabarito inválido", () => {
    const texto =
      "## Questão 1\nObserve e identifique o local.\n[IMAGEM]\nA) Natal\nB) Brasília\nC) Palmas\nD) Cuiabá\nGabarito: B";
    const config = { ...CONFIG_PADRAO, alternativasEsperadas: 4 as const };
    const [q] = montarQuestoes(parseQuestoes(linhasDeTexto(texto)).questoes, config);
    const resultado = prepararExportacao(
      [
        { ...q, area: "Geografia" },
        { ...q, area: "Geografia", resposta: "E" },
      ],
      4,
    );
    expect(resultado.avaliacoes[0]).toMatchObject({
      status: "pronta",
      avisosImagem: [expect.stringContaining("Figura")],
    });
    expect(resultado.avaliacoes[1].status).toBe("bloqueada");
    expect(JSON.parse(resultado.json)).toMatchObject([
      { resposta: "B", enunciado: expect.stringContaining("[IMAGEM]") },
    ]);
  });
});

describe("Rascunho e edição de lote", () => {
  it("recupera edições, avisos, opções e origem e só troca o lote depois da confirmação", async () => {
    const config = { ...CONFIG_PADRAO, anoPadrao: 2024 };
    const questoes = [{ ...fechada, assunto: "Capitais", avisos: ["GAP_NUMERACAO"] as const }];
    const lote = {
      config,
      questoes: [{ ...questoes[0], avisos: [...questoes[0].avisos] }],
      arquivoAtual: "amostra-sintetica.pdf",
      paginasSemTexto: [2],
    };
    const texto = serializarRascunho(lote);
    expect(lerRascunho(texto).lote).toEqual(lote);
    expect(() => lerRascunho(texto.replace('"versao": 4', '"versao": 9'))).toThrow();
    const reabrir = useStore.getState().reabrirRascunho;
    useStore.setState({ questoes: [ce] });
    const recusar = vi.fn(() => false);
    await reabrir(arquivo("rascunho.json", texto), recusar);
    expect(recusar).toHaveBeenCalledOnce();
    expect(useStore.getState().questoes).toEqual([ce]);
    await reabrir(arquivo("caderno.json", "[]"), vi.fn());
    expect(useStore.getState().questoes).toEqual([ce]);
    expect(useStore.getState().erroRascunho).toMatch(/rascunho/i);
    await reabrir(arquivo("rascunho.json", texto), () => true);
    expect(useStore.getState()).toMatchObject(lote);
    expect(JSON.parse(localStorage.getItem("triagem-caderno")!).state).toEqual(lote);
  });

  it("preenche vazios, sobrescreve só as selecionadas e não leva ano para o próximo arquivo", async () => {
    useStore.setState({ questoes: [fechada, ce], config: { ...CONFIG_PADRAO, anoPadrao: 2024 } });
    const edicao = {
      area: "História",
      assunto: "Capitais",
      instituicao: "Banca de teste",
      ano: 2024,
    };
    const { aplicarEdicaoLote, importar } = useStore.getState();
    aplicarEdicaoLote(edicao, false);
    expect(useStore.getState().questoes).toMatchObject([
      { area: "Geografia", assunto: "Capitais", instituicao: "Banca de teste", ano: 2024 },
      { area: "Geografia", assunto: "Capitais", instituicao: "Banca de teste", ano: 2024 },
    ]);
    aplicarEdicaoLote({ ...edicao, ano: 2023 }, true, new Set([ce.id]));
    expect(useStore.getState().questoes).toMatchObject([
      { area: "Geografia", ano: 2024 },
      { area: "História", ano: 2023 },
    ]);
    await importar(
      arquivo("novo.md", "Questão 1\nDescreva a capital do Brasil e sua localização."),
    );
    expect(useStore.getState().questoes[0].ano).toBeNull();
    expect(useStore.getState().config.anoPadrao).toBeNull();
  });
});
