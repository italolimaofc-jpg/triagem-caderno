import { useMemo, useState } from "react";
import { numerarLotes } from "../core/fontes";
import { Progress } from "../components/ui/progress";
import { listarPdfs, selecionarPaginas } from "../core/pdf/reprocessar";
import { useStore } from "../store/useStore";
import type { LotePdf } from "../types";
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO, CLASSE_INPUT } from "./Editor";
import { PromptIa } from "./PromptIa";

export function PainelOcr() {
  const lotes = useStore((s) => s.lotesPdf);
  const questoes = useStore((s) => s.questoes);
  const processando = useStore((s) => s.processando);
  const progresso = useStore((s) => s.ocrProgresso);
  const cancelar = useStore((s) => s.cancelarOcr);
  const pdfs = useMemo(() => listarPdfs(lotes, questoes), [lotes, questoes]);
  const ordem = useMemo(() => numerarLotes(questoes), [questoes]);
  const [loteId, setLoteId] = useState("");
  const selecionado = pdfs.find((p) => p.loteId === loteId) ?? pdfs.at(-1);
  if (!selecionado) return null;

  return (
    <section
      aria-label="OCR seletivo do PDF"
      className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"
    >
      <h2 className="font-serif text-xl">OCR seletivo do PDF</h2>
      {pdfs.length > 1 ? (
        <div className="space-y-1">
          <label htmlFor="ocr-lote" className="text-sm">
            PDF de origem
          </label>
          <select
            id="ocr-lote"
            value={selecionado.loteId}
            disabled={processando}
            className={CLASSE_INPUT}
            onChange={(e) => setLoteId(e.target.value)}
          >
            {pdfs.map((p) => (
              <option key={p.loteId} value={p.loteId}>
                {ordem.has(p.loteId) ? `Lote ${ordem.get(p.loteId)} · ` : ""}
                {p.nomeArquivo}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="break-all text-sm text-zinc-400">{selecionado.nomeArquivo}</p>
      )}

      <SelecaoPaginas
        key={`${selecionado.loteId}-${selecionado.totalPaginas}`}
        lote={selecionado}
      />
      {progresso && (
        <div className="space-y-2" aria-live="polite">
          <Progress value={progresso.porcentagem} aria-label="Progresso do OCR" />
          <p className="text-sm">
            {progresso.indicePagina
              ? `Página ${progresso.paginaAtual} do PDF · ${progresso.indicePagina} de ${progresso.totalPaginas} selecionadas (${progresso.porcentagem}%)`
              : "Preparando reconhecimento no navegador…"}
          </p>
          <button type="button" className={CLASSE_BOTAO} onClick={cancelar}>
            Cancelar OCR
          </button>
        </div>
      )}
    </section>
  );
}

function SelecaoPaginas({ lote }: { lote: LotePdf }) {
  const [entrada, setEntrada] = useState(lote.paginasSuspeitas.join(", "));
  const processo = useStore((s) => s.processando);
  const prepararPdf = useStore((s) => s.prepararPdf);
  const reprocessarPdf = useStore((s) => s.reprocessarPdf);
  const prepararTrechosPdf = useStore((s) => s.prepararTrechosPdf);
  let paginas: number[] = [];
  let erro = "";
  try {
    paginas = selecionarPaginas(entrada, lote.totalPaginas);
  } catch (e) {
    erro = e instanceof Error ? e.message : "Seleção inválida.";
  }

  if (!lote.totalPaginas) {
    return (
      <button
        type="button"
        className={CLASSE_BOTAO}
        disabled={processo}
        onClick={() => void prepararPdf(lote.loteId)}
      >
        {processo ? "Abrindo PDF…" : "Ler páginas do PDF salvo"}
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">
        {lote.totalPaginas} página(s) ·{" "}
        {lote.paginasSuspeitas.length
          ? `Pouco texto nas páginas ${lote.paginasSuspeitas.join(", ")}`
          : "Todas as páginas têm texto suficiente"}
      </p>
      {(lote.paginasOcr.length > 0 || lote.paginasMarkdown.length > 0) && (
        <p className="break-words text-sm text-zinc-400">
          {lote.paginasOcr.length > 0 && `OCR guardado nas páginas ${lote.paginasOcr.join(", ")}. `}
          {lote.paginasMarkdown.length > 0 &&
            `Markdown nas páginas ${lote.paginasMarkdown.join(", ")}.`}
        </p>
      )}
      <label className="block space-y-1 text-sm">
        Páginas selecionadas
        <input
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          disabled={processo}
          className={CLASSE_INPUT}
          placeholder="Ex.: 2, 4-6"
          aria-invalid={!!erro}
        />
      </label>
      {erro && (
        <p role="alert" className="text-sm text-amber-300">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={processo || !lote.paginasSuspeitas.length}
          onClick={() => setEntrada(lote.paginasSuspeitas.join(", "))}
        >
          Selecionar suspeitas
        </button>
        <button
          type="button"
          className={CLASSE_BOTAO_PRIMARIO}
          disabled={processo || !paginas.length}
          onClick={() => void reprocessarPdf(lote.loteId, { tipo: "ocr", paginas })}
        >
          Reconhecer páginas ({paginas.length})
        </button>
      </div>
      <p className="text-xs text-zinc-400">
        Na primeira execução, o navegador baixa os recursos do OCR. O PDF fica no dispositivo.
      </p>
      <PromptIa
        key={paginas.join(",")}
        habilitado={!!paginas.length}
        ocupado={processo}
        preparar={() => prepararTrechosPdf(lote.loteId, paginas)}
        aplicar={(texto) => reprocessarPdf(lote.loteId, { tipo: "markdown", paginas, texto })}
      />
    </div>
  );
}
