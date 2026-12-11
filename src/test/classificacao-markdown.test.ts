import { beforeEach, describe, expect, it } from "vitest";
import { prepararExportacao } from "../core/exportacao";
import { useStore } from "../store/useStore";
import { CONFIG_PADRAO, type QuestaoExport } from "../types";

const prova = `
## Questão 01
(UFPE 2025) Descreva a conduta na asma.
**Área:** Pediatria
Assunto: Síndrome nefrótica
Assunto: Repetido
Tags: Revisão clínica
Resposta: Resposta modelo.
Comentário: Comentário da prova.

## Questão 02
Descreva a asma.
AREA: Pediatria
Assunto:
Resposta: Resposta modelo.

## Questão 03
Descreva a asma.
Área:
Assunto: Exacerbação aguda
Resposta: Resposta modelo.

## Questão 04
(UFPE 2025) Como reconhecer a condição?
A) Primeira
B) Segunda
C) Terceira
D) Quarta
Área: Pediatria
Assunto: Conduta inicial
Comentário: Justificativa preservada.
Gabarito: B

## Questão 05
Descreva o quadro.
Resposta: Resposta modelo.
`;

describe("área e assunto na importação direta", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      config: {
        ...CONFIG_PADRAO,
        areaPadrao: "Clínica Médica",
        assuntoPadrao: "Padrão",
        alternativasEsperadas: 4,
        dicionarioArea: [{ area: "Pneumologia", tag: "asma", prioridade: "normal" }],
        dicionarioAssunto: [
          { area: "Pneumologia", assunto: "Asma no adulto", tag: "asma" },
          { area: "Pediatria", assunto: "Asma pediátrica", tag: "asma" },
        ],
      },
      questoes: [],
      erro: null,
    });
  });

  it("lê os campos individualmente e os mantém no JSON sem alterar o conteúdo", async () => {
    await useStore.getState().importar({ name: "prova.md", text: async () => prova } as File);
    const lote = useStore.getState();
    expect(lote.erro).toBeNull();
    expect(lote.questoes.map(({ area, assunto }) => [area, assunto])).toEqual([
      ["Pediatria", "Síndrome nefrótica"],
      ["Pediatria", "Asma pediátrica"],
      ["Pneumologia", "Exacerbação aguda"],
      ["Pediatria", "Conduta inicial"],
      ["Clínica Médica", "Padrão"],
    ]);
    const exportadas: QuestaoExport[] = JSON.parse(prepararExportacao(lote.questoes, 4).json);
    expect(exportadas[0]).toMatchObject({
      area: "Pediatria",
      assunto: "Síndrome nefrótica",
      enunciado: "Descreva a conduta na asma.",
      instituicao: "UFPE",
      ano: 2025,
      tags: ["Revisão clínica"],
      resposta_modelo: "Resposta modelo.",
      explicacao: "Comentário da prova.",
    });
    expect(exportadas[3]).toMatchObject({
      area: "Pediatria",
      assunto: "Conduta inicial",
      enunciado: "Como reconhecer a condição?",
      alternativas: [
        { letra: "A", texto: "Primeira" },
        { letra: "B", texto: "Segunda" },
        { letra: "C", texto: "Terceira" },
        { letra: "D", texto: "Quarta" },
      ],
      resposta: "B",
      explicacao: "Justificativa preservada.",
    });
  });

  it("preserva o Markdown do comentário da importação até a exportação", async () => {
    const comentario = [
      "**Resumo do conteúdo**",
      "Resumo com **destaque** e *itálico*.",
      "",
      "**Resolução**",
      "**Resposta correta:** A, pelo raciocínio a seguir.",
      "**A)** Primeira explicação.",
      "**B)** Segunda explicação.",
      "",
      "**Pontos-chave**",
      "- Primeiro ponto.",
      "- Segundo ponto.",
      "",
      "**Atenção**",
      "Um alerta que não substitui o gabarito.",
      "",
      "**Fontes consultadas**",
      "- [Documento](https://example.org/documento).",
    ].join("\n");
    const prova = [
      "## Questão 01",
      "(UFPE 2025) **Enunciado** da primeira questão.",
      "A) **Primeira**",
      "B) Segunda",
      "C) Terceira",
      "D) Quarta",
      "Área: Pediatria",
      "Assunto: Conduta inicial",
      "**Comentário:**",
      comentario,
      "Gabarito: A",
      "",
      "## Questão 02",
      "Enunciado da segunda questão.",
      "Resposta: Espelho de resposta.",
      "Comentário: **Comentário separado** do espelho.",
    ].join("\n");
    await useStore.getState().importar({
      name: "prova.md",
      text: async () => prova.replace(/\n/g, "\r\n"),
    } as File);
    const { questoes, erro } = useStore.getState();
    expect(erro).toBeNull();
    expect(questoes).toHaveLength(2);
    const exportadas: QuestaoExport[] = JSON.parse(prepararExportacao(questoes, 4).json);
    expect(exportadas[0]).toMatchObject({
      enunciado: "Enunciado da primeira questão.",
      area: "Pediatria",
      assunto: "Conduta inicial",
      instituicao: "UFPE",
      ano: 2025,
      resposta: "A",
      explicacao: comentario,
    });
    expect(exportadas[0].alternativas[0].texto).toBe("Primeira");
    expect(exportadas[1]).toMatchObject({
      resposta_modelo: "Espelho de resposta.",
      explicacao: "**Comentário separado** do espelho.",
    });
  });

  it("não interpreta os mesmos rótulos como metadados em TXT", async () => {
    await useStore.getState().importar({
      name: "prova.txt",
      text: async () => "Questão 1\nÁrea: Pediatria\nAssunto: Asma\nResposta: Espelho.",
    } as File);
    const [questao] = useStore.getState().questoes;
    expect(questao.enunciado).toContain("Área: Pediatria");
    expect(questao.enunciado).toContain("Assunto: Asma");
    expect(questao.area).not.toBe("Pediatria");
    expect(questao.assunto).not.toBe("Asma");
  });
});
