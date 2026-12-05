import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useStore } from "@/store/useStore";
import { prepararExportacao } from "@/core/exportacao";
import { serializarRascunho } from "@/core/rascunho";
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
  const alternativasEsperadas = useStore((s) => s.config.alternativasEsperadas);
  const { avaliacoes, contagem, json } = useMemo(
    () => prepararExportacao(questoes, alternativasEsperadas),
    [questoes, alternativasEsperadas],
  );

  return (
    <div className="min-w-0 space-y-4 pb-24">
      <h1 className="font-serif text-4xl">Exportar</h1>
      <p className="text-sm text-zinc-400">
        {contagem.pronta} prontas · {contagem.revisar} para revisar · {contagem.bloqueada}{" "}
        bloqueadas
      </p>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">JSON do Caderno</h2>
        <div className="flex flex-wrap gap-2">
          <button
            className={CLASSE_BOTAO_PRIMARIO}
            disabled={!contagem.pronta}
            onClick={() => baixarJson(json)}
          >
            Exportar só as prontas
          </button>
          <button
            className={CLASSE_BOTAO}
            disabled={!contagem.pronta}
            onClick={() => void copiarTexto(json)}
          >
            Copiar JSON do Caderno
          </button>
        </div>
        {contagem.pronta > 0 && (
          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs">
            {json}
          </pre>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Rascunho do Triagem</h2>
        <p className="text-sm text-zinc-400">
          Guarda o lote inteiro para continuar a revisão na aba Enviar.
        </p>
        <button
          className={CLASSE_BOTAO}
          disabled={!questoes.length}
          onClick={() =>
            baixarJson(serializarRascunho(useStore.getState()), "rascunho-triagem-caderno")
          }
        >
          Baixar rascunho com pendências
        </button>
      </section>

      {contagem.revisar + contagem.bloqueada > 0 && (
        <section className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
          <h2 className="font-serif text-xl">Pendências</h2>
          <ul className="space-y-2 text-sm">
            {avaliacoes.map(
              ({ status, motivos }, i) =>
                status !== "pronta" && (
                  <li key={questoes[i].id}>
                    <strong>Questão {questoes[i].numero ?? `sem número (posição ${i + 1})`}</strong>
                    {" · "}
                    {status === "bloqueada" ? "Bloqueada" : "Revisar"}
                    <ul className="list-disc pl-5">
                      {motivos.map((motivo) => (
                        <li key={motivo}>{motivo}</li>
                      ))}
                    </ul>
                  </li>
                ),
            )}
          </ul>
          <Link to="/revisar" className={CLASSE_BOTAO}>
            Revisar lote
          </Link>
        </section>
      )}
    </div>
  );
}
