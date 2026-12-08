import { beforeEach, describe, expect, it } from "vitest";
import { prepararExportacao } from "../core/exportacao";
import { lerRascunho, serializarRascunho } from "../core/rascunho";
import { normalizarTagsQuestao } from "../core/tagsQuestao";
import { useStore } from "../store/useStore";
import { CONFIG_PADRAO, type QuestaoExport } from "../types";

const prova = `
## Questão 01
Observe a figura e assinale a opção pedida.
[IMAGEM]
A) Alfa
B) Beta
C) Gama
D) Delta
Tags: Crise asmática grave; crise asmatica grave; Corticoide  sistêmico
Gabarito: B
Comentário: Comentário original.

## Questão 02
Julgue a afirmação sobre o atendimento de emergência.
Gabarito: C
**Tags:** Oxigenoterapia

## Questão 03
Analise as afirmações sobre a avaliação inicial do paciente.
(V) Primeira afirmação.
(F) Segunda afirmação.
(V) Terceira afirmação.
(F) Quarta afirmação.
Tags: Avaliação inicial

## Questão 04
Descreva a estratégia adotada no primeiro atendimento.
Tags: Conduta inicial
Resposta: Resposta modelo da questão.
Comentário: Comentário da questão.
Tags: Monitorização

## Questão 05
Julgue esta afirmação sem sugestões confiáveis.
Gabarito: E
`;

describe("tags na importação de provas Markdown", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      config: { ...CONFIG_PADRAO, areaPadrao: "Pediatria", alternativasEsperadas: 4 },
      questoes: [], arquivoAtual: null, paginasSemTexto: [], processando: false, erro: null,
    });
  });

  it("leva as tags aos quatro tipos no JSON, sem interferir no conteúdo ou na figura", async () => {
    await useStore.getState().importar({ name: "prova.md", text: async () => prova } as File);
    const lote = useStore.getState();
    expect(lote.erro).toBeNull();
    const { questoes } = lerRascunho(serializarRascunho(lote)).lote;
    const { json } = prepararExportacao(questoes, 4);
    const exportadas: QuestaoExport[] = JSON.parse(json);
    expect(exportadas.map((q) => [q.tipo, q.tags])).toEqual([
      ["fechada", ["Crise asmática grave", "Corticoide sistêmico"]],
      ["certo_errado", ["Oxigenoterapia"]],
      ["vf", ["Avaliação inicial"]],
      ["discursiva", ["Conduta inicial", "Monitorização"]],
      ["certo_errado", undefined],
    ]);
    expect(exportadas[0]).toMatchObject({
      enunciado: expect.stringContaining("[IMAGEM]"),
      alternativas: expect.arrayContaining([{ letra: "D", texto: "Delta" }]),
      resposta: "B",
      explicacao: "Comentário original.",
    });
    expect(exportadas[3]).toMatchObject({
      resposta_modelo: "Resposta modelo da questão.",
      explicacao: "Comentário da questão.",
    });
    expect(exportadas[4]).not.toHaveProperty("tags");
    expect(questoes.map((q) => q.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(questoes.map((q) => `${q.enunciado}${q.explicacao}`).join(" ")).not.toContain("Tags:");
  });

  it("não converte texto comum de um arquivo TXT em metadados", async () => {
    const txt = "Questão 1\nTags: parte normal do texto.\nDescreva o caso.\nResposta: Espelho.";
    await useStore.getState().importar({ name: "prova.txt", text: async () => txt } as File);
    const [q] = useStore.getState().questoes;
    expect(q?.enunciado).toContain("Tags: parte normal do texto.");
    expect(q).not.toHaveProperty("tags");
  });

  it("normaliza, deduplica e respeita limites sem contar pares Unicode duas vezes", () => {
    const noLimite = "🩺".repeat(40);
    expect(normalizarTagsQuestao([
      "  Inflamação   Aguda ", "inflamacao aguda", "", "x".repeat(41), noLimite,
      ...Array.from({ length: 12 }, (_, i) => `tema ${i + 1}`),
    ])).toEqual(["Inflamação Aguda", noLimite, ...Array.from({ length: 8 }, (_, i) => `tema ${i + 1}`)]);
  });
});
