import { useState } from "react";
import { Copy } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";
import { copiarTexto } from "../lib/arquivo";
import { CLASSE_BOTAO, CLASSE_INPUT } from "./Editor";

export const PROMPT_IA = `Organize em Markdown somente os trechos selecionados abaixo.
- Mantenha os cabeçalhos <!-- página N -->, a ordem das páginas e os números originais das questões.
- Preserve o texto e a ordem dos enunciados, alternativas, afirmações e comentários.
- Use uma linha "Questão N" antes de cada questão já numerada. Formate alternativas como A), B), C), D) ou E) somente se existirem na fonte.
- Preserve as marcações de Certo/Errado e V/F que estiverem na fonte. Nunca preencha uma marca ausente.
- Marque texto ilegível como [ILEGÍVEL]. Se faltar a resposta, escreva "Gabarito: [SEM GABARITO]".
- Nunca invente alternativas, respostas, explicações ou partes ilegíveis.
- Devolva somente o Markdown com os trechos selecionados.`;

interface Props {
  habilitado: boolean;
  ocupado: boolean;
  preparar: () => Promise<string>;
  aplicar: (markdown: string) => Promise<void>;
}

export function PromptIa({ habilitado, ocupado, preparar, aplicar }: Props) {
  const [trechos, setTrechos] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [erro, setErro] = useState("");
  const [preparando, setPreparando] = useState(false);

  async function carregarTrechos() {
    setPreparando(true);
    setErro("");
    try {
      setTrechos(await preparar());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível preparar os trechos.");
    } finally {
      setPreparando(false);
    }
  }

  return (
    <Collapsible className="space-y-3 rounded-lg border border-zinc-800 p-3">
      <CollapsibleTrigger className="text-left text-sm font-medium text-zinc-100">
        Organizar trechos em Markdown (opcional)
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3">
        <p className="text-sm text-zinc-400">
          Prepare só as páginas selecionadas. Se quiser usar o prompt fora do Triagem, copie os
          trechos e decida onde colar. O Triagem mantém o processamento local.
        </p>
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={!habilitado || ocupado || preparando}
          onClick={() => void carregarTrechos()}
        >
          {preparando ? "Preparando…" : "Preparar trechos selecionados"}
        </button>
        {erro && (
          <p role="alert" className="text-sm text-amber-300">
            {erro}
          </p>
        )}
        {trechos && (
          <>
            <label className="block space-y-1 text-sm">
              Prompt com trechos selecionados
              <textarea
                className={CLASSE_INPUT}
                value={`${PROMPT_IA}\n\n${trechos}`}
                rows={8}
                readOnly
              />
            </label>
            <button
              type="button"
              className={CLASSE_BOTAO}
              onClick={() => void copiarTexto(`${PROMPT_IA}\n\n${trechos}`)}
            >
              <span className="inline-flex items-center gap-2">
                <Copy className="size-3.5" aria-hidden />
                Copiar prompt e trechos
              </span>
            </button>
          </>
        )}
        <label className="block space-y-1 text-sm">
          Cole o Markdown conferido na fonte
          <textarea
            className={CLASSE_INPUT}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder="<!-- página 2 -->"
            rows={6}
            maxLength={2_000_000}
          />
        </label>
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={!habilitado || ocupado || !markdown.trim()}
          onClick={() => void aplicar(markdown)}
        >
          Aplicar Markdown às páginas selecionadas
        </button>
      </CollapsibleContent>
    </Collapsible>
  );
}
