import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useStore } from "@/store/useStore";
import { paraExportacao } from "@/core/montar";
import { questaoExportSchema } from "@/types";
import { baixarJson, copiarTexto } from "@/lib/arquivo";
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO } from "@/ui/Editor";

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
  const arr = useMemo(() => questoes.map(paraExportacao), [questoes]);
  const erros = useMemo(
    () => arr.flatMap((q, i) => { const r = questaoExportSchema.safeParse(q); return r.success ? [] : [{ i, msg: r.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") }]; }),
    [arr],
  );
  const json = useMemo(() => JSON.stringify(arr, null, 2), [arr]);
  const bloqueado = erros.length > 0 || arr.length === 0;

  return (
    <div className="space-y-4 pb-24">
      <h1 className="font-serif text-4xl">Exportar</h1>
      <p className="text-sm text-zinc-400">{arr.length} questões · {erros.length} com erro de validação</p>
      {erros.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          {erros.slice(0, 20).map((e) => <li key={e.i}>Questão #{e.i + 1}: {e.msg}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={CLASSE_BOTAO_PRIMARIO} disabled={bloqueado} onClick={() => baixarJson(json)}>Baixar JSON</button>
        <button className={CLASSE_BOTAO} disabled={bloqueado} onClick={() => void copiarTexto(json)}>Copiar JSON</button>
      </div>
      <pre className="max-h-[60vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs">{json}</pre>
    </div>
  );
}
