import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Badges, Card, Chip } from "@/ui/base";
import { useStore } from "@/store/useStore";
import { ehDescartada } from "@/core/status";
import type { Questao } from "@/types";

export const Route = createFileRoute("/avisos")({
  head: () => ({
    meta: [
      { title: "Avisos — Triagem Caderno" },
      { name: "description", content: "Questões com avisos e fragmentos descartados." },
      { property: "og:title", content: "Avisos — Triagem Caderno" },
      { property: "og:description", content: "Questões com avisos e fragmentos descartados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Avisos,
});

function Avisos() {
  const [aba, setAba] = useState<"avisos" | "descartadas">("avisos");
  const questoes = useStore((s) => s.questoes);
  const abrir = useStore((s) => s.abrirQuestao);
  const navigate = useNavigate();
  const avisos = questoes.filter((q) => !ehDescartada(q) && q.status.length);
  const descartadas = questoes.filter(ehDescartada);
  const lista = aba === "avisos" ? avisos : descartadas;

  const ir = (q: Questao) => {
    abrir(q.uid, aba === "descartadas");
    void navigate({ to: "/revisar" });
  };

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl">Avisos</h1>
      <div className="flex gap-2">
        <Chip ativo={aba === "avisos"} onClick={() => setAba("avisos")}>Avisos ({avisos.length})</Chip>
        <Chip ativo={aba === "descartadas"} onClick={() => setAba("descartadas")}>Descartadas ({descartadas.length})</Chip>
      </div>
      {!lista.length && (
        <Card><p className="text-muted">{aba === "avisos" ? "Nenhuma questão com aviso." : "Nenhuma questão descartada."}</p></Card>
      )}
      <ul className="space-y-2">
        {lista.map((q) => (
          <li key={q.uid}>
            <button onClick={() => ir(q)} className="w-full rounded-card border border-line bg-card p-4 text-left hover:border-muted">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="font-serif text-lg">Questão {q.numero}</span>
                <span className="truncate text-xs text-muted">{q.arquivo}</span>
              </div>
              <p className="mb-2 text-sm text-muted">
                {q.enunciado ? (q.enunciado.length > 100 ? `${q.enunciado.slice(0, 100)}…` : q.enunciado) : "(sem enunciado)"}
              </p>
              <Badges status={q.status} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
