import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { baixarJson } from "../lib/arquivo";
import { Exportar } from "../routes/exportar";
import { useStore } from "../store/useStore";
import { CONFIG_PADRAO, type Questao } from "../types";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: ReactNode }) => <a href="/revisar">{children}</a>,
}));

vi.mock("../lib/arquivo", () => ({
  baixarJson: vi.fn(),
  copiarTexto: vi.fn(),
}));

afterEach(cleanup);

it("deixa baixar o lote com imagem pendente e enunciado curto, excluindo gabarito inválido", () => {
  const pronta: Questao = {
    id: "figura",
    numero: 1,
    tipo: "fechada",
    area: "Geografia",
    assunto: "Capitais",
    instituicao: "",
    ano: null,
    dificuldade: "",
    enunciado: "Observe a figura abaixo e identifique a capital. [IMAGEM]",
    alternativas: ["Natal", "Brasília", "Palmas", "Cuiabá"].map((texto, i) => ({
      texto,
      letra: "ABCD"[i],
    })),
    resposta: "B",
    explicacao: "",
    avisos: ["REF_IMAGEM"],
    areasCandidatas: [],
    casoCompartilhado: false,
  };
  useStore.setState({
    config: { ...CONFIG_PADRAO, alternativasEsperadas: 4 },
    questoes: [
      pronta,
      { ...pronta, id: "invalida", numero: 2, resposta: "E" },
      { ...pronta, id: "curta", numero: 3, enunciado: "Capital?", avisos: [] },
    ],
  });
  render(<Exportar />);

  expect(screen.getByText("Questão 1")).toBeVisible();
  expect(screen.getByText(/exportável com imagem pendente/i)).toBeVisible();
  expect(screen.getByText(/exportável com enunciado curto/i)).toBeVisible();
  expect(screen.getByText(/não corresponde a uma alternativa/i)).toBeVisible();
  const botao = screen.getByRole("button", { name: "Exportar só as prontas" });
  expect(botao).toBeEnabled();
  fireEvent.click(botao);
  expect(baixarJson).toHaveBeenCalledOnce();
  const [json] = vi.mocked(baixarJson).mock.calls[0];
  const exportadas = JSON.parse(json);
  expect(exportadas).toHaveLength(2);
  expect(exportadas[1]).toMatchObject({ enunciado: "Capital?", resposta: "B" });
  expect(exportadas[1]).not.toHaveProperty("enunciadoCurto");
  expect(exportadas[0]).toMatchObject({ resposta: "B", enunciado: pronta.enunciado });
  expect(exportadas[0]).not.toHaveProperty("imagens");
  expect(exportadas[0]).not.toHaveProperty("avisosImagem");
});
