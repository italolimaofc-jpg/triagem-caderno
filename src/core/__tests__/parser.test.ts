import { describe, expect, it } from "vitest";
import { readMd } from "../md/readMd";
import { processarLinhas } from "../processar";
import { paraExport } from "../exportar";
import type { Config } from "../../types";

const cfg: Config = { areaPadrao: "Geral", dificuldadePadrao: "Média", instituicaoPadrao: null, anoPadrao: null, dicionarioArea: {} };

const MD = `# Questão 1 Transplante Cardíaco
**Inotrópicos**

A paciente de 54 anos, com insuficiência cardíaca avançada, aguarda transplante. Qual é a conduta?
A) Dobutamina
B) Milrinona
C) Levosimendana
D) Digoxina
E) Furosemida
4000190745

# Questão 2
Texto curto
A) Só uma

## Gabarito
1 C 2 A
`;

describe("parser", () => {
  const r = processarLinhas(readMd(MD), cfg, "t.md");
  it("extrai 2 questões", () => expect(r.questoes).toHaveLength(2));
  it("questão 1 completa e com gabarito C", () => {
    const q = r.questoes[0]!;
    expect(q.enunciado.startsWith("A paciente de 54 anos")).toBe(true);
    expect(q.alternativas).toEqual(["Dobutamina", "Milrinona", "Levosimendana", "Digoxina", "Furosemida"]);
    expect(q.resposta).toBe("C");
    expect(q.codigoId).toBe("4000190745");
  });
  it("questão 2 é fragmento descartado e fora do export", () => {
    const q = r.questoes[1]!;
    expect(q.status).toContain("DESCARTADA_SEM_ENUNCIADO");
    expect(q.status).toContain("DESCARTADA_SEM_ALTERNATIVAS");
    expect(paraExport(r.questoes)).toHaveLength(1);
  });
});
