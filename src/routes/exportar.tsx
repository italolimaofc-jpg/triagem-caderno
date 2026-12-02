import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BtnPrimary, Card, ChipOutline } from "@/ui/base";
import { useStore } from "@/store/useStore";
import { ehDescartada } from "@/core/status";
import { paraExport, validarExport } from "@/core/exportar";
import { baixarJson, copiarTexto } from "@/lib/arquivo";

export const Route = createFileRoute("/exportar")({
  head: () => ({
    meta: [
      { title: "Exportar JSON — Triagem Caderno" },
      { name: "description", content: "Copie ou baixe o JSON padronizado das questões." },
      { property: "og:title", content: "Exportar JSON — Triagem Caderno" },
      { property: "og:description", content: "Copie ou baixe o JSON padronizado das questões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Exportar,
});

function Exportar() {
  const questoes = useStore((s) => s.questoes);
  const arquivos = useStore((s) => s.arquivos);
  const [arquivo, setArquivo] = useState("__todos__");
  const base = useMemo(() => (arquivo === "__todos__" ? questoes : questoes.filter((q) => q.arquivo === arquivo)), [questoes, arquivo]);
  const arr = useMemo(() => paraExport(base), [base]);
  const erros = useMemo(() => validarExport(arr), [arr]);
  const json = useMemo(() => JSON.stringify(arr, null, 2), [arr]);
  const descartadas = base.filter(ehDescartada).length;
  const semGab = arr.filter((q) => q.resposta === null).length;
  const bloqueado = erros.length > 0 || arr.length === 0;

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl">Exportar</h1>
      <p className="text-sm text-muted" data-testid="resumo-export">
        {arr.length} exportadas · {descartadas} descartadas · {semGab} sem gabarito
      </p>
      {arquivos.length > 1 && (
        <label className="block space-y-1.5">
          <span className="text-sm text-muted">Exportar</span>
          <select value={arquivo} onChange={(e) => setArquivo(e.target.value)} className="h-12 w-full rounded-btn border border-line bg-card px-3 text-ink">
            <option value="__todos__">Todos os arquivos</option>
            {arquivos.map((a) => <option key={a.nome} value={a.nome}>Apenas {a.nome}</option>)}
          </select>
        </label>
      )}
      {erros.length > 0 && (
        <Card className="space-y-2 border-brand" role="alert">
          <p className="text-sm font-semibold text-brand">Corrija antes de exportar:</p>
          <ul className="space-y-1 text-sm text-ink">
            {erros.map((e) => <li key={e.indice}>#{e.indice + 1}: {e.mensagem}</li>)}
          </ul>
        </Card>
      )}
      <pre className="max-h-[50vh] overflow-auto rounded-card border border-line bg-card p-4 font-mono text-xs text-ink" data-testid="json">{json}</pre>
      <BtnPrimary disabled={bloqueado} onClick={() => void copiarTexto(json)}>Copiar JSON</BtnPrimary>
      <ChipOutline disabled={bloqueado} onClick={() => baixarJson(json)} className="w-full">Baixar .json</ChipOutline>
    </div>
  );
}
