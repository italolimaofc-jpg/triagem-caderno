import { beforeEach, describe, expect, it } from "vitest";
import { avaliarExportacao } from "../core/exportacao";
import { aplicarVinculos, prepararGabarito, type VinculoGabarito } from "../core/gabarito";
import { interpretarGabarito } from "../core/lerGabarito";
import { serializarRascunho } from "../core/rascunho";
import { useStore } from "../store/useStore";
import { CONFIG_PADRAO, type Questao } from "../types";

const alvo = { loteId: "prova-1", versao: "A" };
const arquivo = (texto: string, nome = "gabarito.md") =>
  interpretarGabarito(
    texto.split("\n").map((linha) => ({ texto: linha })),
    nome,
  );
const questao = (numero: number, parcial: Partial<Questao> = {}): Questao => ({
  id: `q${numero}`,
  numero,
  tipo: "fechada",
  area: "Geografia",
  assunto: "",
  instituicao: "",
  ano: null,
  dificuldade: "",
  enunciado: "Qual estrutura aparece no mapa apresentado?",
  alternativas: ["A", "B", "C", "D"].map((letra) => ({ letra, texto: `Alternativa ${letra}` })),
  resposta: "",
  explicacao: "",
  avisos: [],
  areasCandidatas: [],
  casoCompartilhado: false,
  fonte: { ...alvo, nomeArquivo: "origem.pdf", numeroOriginal: numero, metodo: "pdf" },
  ...parcial,
});
const escolher = (item: VinculoGabarito, indice = 0) => ({
  numero: item.numero,
  assinatura: item.assinatura!,
  valor: item.opcoes[indice].valor,
});

beforeEach(() => {
  localStorage.clear();
  useStore.getState().limparTudo();
  useStore.getState().setConfig({ alternativasEsperadas: 4 });
});

describe("leitura de gabarito separado", () => {
  it("lê pares explícitos, Markdown e seções de versão, sem aproveitar linhas parcialmente entendidas", () => {
    const gabarito = arquivo(
      "01 - A\n# Gabarito oficial – Versão A\n| Questão | Resposta |\n|---|---|\n| 020 | V-F-V-F |\n21) Certo; Questão 22: anulada\n23 - C comentário\n**Caderno:B**\n20 - D\nTipo Azul: 04 - E",
    );
    expect(gabarito.entradas.map(({ numero, valor, versao }) => [numero, valor, versao])).toEqual([
      [1, "A", undefined],
      [20, "V-F-V-F", "A"],
      [21, "CERTO", "A"],
      [22, "ANULADA", "A"],
      [20, "D", "B"],
      [4, "E", "AZUL"],
    ]);
    expect(gabarito.linhasIgnoradas).toBe(1);
  });

  it("não trata pares sem cabeçalho como um arquivo sem versão quando há uma seção ilegível", () => {
    const gabarito = arquivo("1 - B\nVersão A\n1 - A com comentário");
    expect(gabarito.versoes).toEqual(["A"]);
    expect(prepararGabarito([questao(1)], alvo, gabarito)[0].situacao).toBe("semResposta");
  });

  it("preserva a página do PDF e mantém o número original mesmo quando a lista foi reordenada", () => {
    const gabarito = interpretarGabarito(
      [
        { texto: "3 - B", pagina: 2 },
        { texto: "1 - C", pagina: 4 },
      ],
      "gabarito.pdf",
    );
    const questoes = [questao(3, { numero: 7 }), questao(1)];
    const previa = prepararGabarito(questoes, alvo, gabarito);
    const resultado = aplicarVinculos(
      questoes,
      alvo,
      gabarito,
      previa.map((i) => escolher(i)),
      "op",
      4,
    );
    expect(resultado.questoes.map((q) => [q.numero, q.resposta, q.origemGabarito?.pagina])).toEqual(
      [
        [7, "B", 2],
        [1, "C", 4],
      ],
    );
  });
});

describe("prévia e aplicação", () => {
  it("mantém lotes e versões separados e distingue conflitos, iguais, anuladas e números sem par", () => {
    const outras = [
      questao(1, { id: "outra-versao", fonte: { ...questao(1).fonte!, versao: "B" } }),
      questao(1, { id: "outro-lote", fonte: { ...questao(1).fonte!, loteId: "prova-2" } }),
      questao(1, { id: "sem-origem", fonte: undefined }),
    ];
    const questoes = [
      ...outras,
      questao(1),
      questao(2, { resposta: "D" }),
      questao(3, { resposta: "B" }),
      questao(4, { resposta: "A" }),
      questao(5),
      questao(7),
      questao(7, { id: "duplicada" }),
    ];
    const gabarito = arquivo(
      "1 - A\nVersão B\n1 - C\nVersão A\n1 - B\n2 - D\n3 - C\n4 - ANULADA\n6 - A\n7 - A",
    );
    const previa = prepararGabarito(questoes, alvo, gabarito);
    expect(previa.map(({ situacao, escolher }) => [situacao, escolher])).toEqual([
      ["novo", false],
      ["igual", false],
      ["conflito", true],
      ["anulada", true],
      ["semResposta", false],
      ["semQuestao", false],
      ["conflito", false],
    ]);
    expect(previa[6].opcoes).toEqual([]);
    const resultado = aplicarVinculos(
      questoes,
      alvo,
      gabarito,
      [escolher(previa[0]), escolher(previa[3])],
      "op",
      4,
    );
    expect(resultado.questoes.slice(0, 3)).toEqual(outras);
    expect(resultado.questoes[3].resposta).toBe("B");
    expect(resultado.questoes[4].origemGabarito).toBeUndefined();
    expect(resultado.questoes[5].resposta).toBe("B");
    expect(resultado.questoes[6]).toMatchObject({ anulada: true, resposta: "" });
    expect(resultado.questoes[6].avisos).not.toContain("SEM_GABARITO");
    expect(avaliarExportacao(resultado.questoes[6], 4).status).toBe("bloqueada");
  });

  it("mostra todas as alternativas válidas quando o arquivo diverge e exige escolha para cada conflito", () => {
    const questoes = [
      questao(1),
      questao(2, { tipo: "vf" }),
      questao(3, { tipo: "certo_errado", alternativas: [] }),
      questao(4, { tipo: "discursiva", alternativas: [] }),
      questao(5),
    ];
    const gabarito = arquivo("1 - A 1 - B\n2 - VFFV\n3 - Errado\n4 - B\n5 - A 5 - E");
    const previa = prepararGabarito(questoes, alvo, gabarito);
    expect(previa.map((item) => item.opcoes.map((opcao) => opcao.valor))).toEqual([
      ["A", "B"],
      ["V-F-F-V"],
      ["E"],
      [],
      ["A"],
    ]);
    expect(previa.map((item) => item.escolher)).toEqual([true, false, false, true, true]);
    expect(previa[4].motivo).toContain("E");
    const { questoes: aplicadas } = aplicarVinculos(
      questoes,
      alvo,
      gabarito,
      [escolher(previa[0], 1), escolher(previa[1]), escolher(previa[2])],
      "op",
      4,
    );
    expect(aplicadas.map((q) => q.resposta)).toEqual(["B", "V-F-F-V", "E", "", ""]);
  });

  it("recusa decisões de uma prévia desatualizada", () => {
    const gabarito = arquivo("1 - C");
    const previa = prepararGabarito([questao(1)], alvo, gabarito);
    const alterada = questao(1, { resposta: "A" });
    const resultado = aplicarVinculos([alterada], alvo, gabarito, [escolher(previa[0])], "op", 4);
    expect(resultado.questoes).toEqual([alterada]);
    expect(resultado.desatualizadas).toBe(1);
  });

  it("pede confirmação explícita ao revalidar uma resposta que veio de outra versão", () => {
    const gabarito = arquivo("1 - B");
    const q = questao(1, {
      resposta: "B",
      origemGabarito: {
        ...alvo,
        versao: "B",
        operacaoId: "outra",
        arquivo: "anterior.txt",
        linha: 1,
      },
    });
    expect(avaliarExportacao(q, 4).status).toBe("revisar");
    const [item] = prepararGabarito([q], alvo, gabarito);
    expect(item).toMatchObject({ escolher: true, situacao: "conflito" });
    const { questoes } = aplicarVinculos([q], alvo, gabarito, [escolher(item)], "nova", 4);
    expect(questoes[0].origemGabarito?.versao).toBe("A");
    expect(avaliarExportacao(questoes[0], 4).status).toBe("pronta");
    expect(avaliarExportacao(questoes[0], 4).questao).not.toHaveProperty("origemGabarito");
  });
});

describe("proveniência e desfazer", () => {
  it("persiste a última aplicação no rascunho e preserva respostas editadas, mesmo se voltarem ao valor aplicado", async () => {
    const a = questao(1, { resposta: "D" });
    const b = questao(2, { resposta: "B" });
    useStore.setState({ questoes: [a, b], config: { ...CONFIG_PADRAO, alternativasEsperadas: 4 } });
    const gabarito = arquivo("Versão A\n1 - C\n2 - ANULADA");
    const previa = prepararGabarito([a, b], alvo, gabarito);
    expect(
      useStore.getState().aplicarGabarito(
        alvo,
        gabarito,
        previa.map((item) => escolher(item)),
      ),
    ).toEqual({
      aplicadas: 2,
      desatualizadas: 0,
    });

    const texto = serializarRascunho(useStore.getState());
    useStore.getState().limparTudo();
    await useStore.getState().reabrirRascunho({ text: async () => texto } as File, () => true);
    expect(useStore.getState().ultimaAplicacaoGabarito?.alteracoes).toHaveLength(2);
    const atualizar = useStore.getState().atualizarQuestao;
    atualizar("q1", { resposta: "A" });
    atualizar("q1", { resposta: "C" });
    atualizar("q2", { assunto: "Revisão posterior preservada" });

    expect(useStore.getState().desfazerGabarito()).toEqual({ restauradas: 1, preservadas: 1 });
    expect(useStore.getState().questoes).toMatchObject([
      { resposta: "C" },
      { resposta: "B", assunto: "Revisão posterior preservada" },
    ]);
    expect(useStore.getState().questoes.every((q) => !q.anulada && !q.origemGabarito)).toBe(true);
    expect(useStore.getState().ultimaAplicacaoGabarito).toBeUndefined();
  });
});
