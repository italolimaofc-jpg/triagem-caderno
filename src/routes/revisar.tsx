import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badges, Card, ChipOutline, ROTULO } from "@/ui/base";
import { Pager } from "@/ui/TabBar";
import { Editor } from "@/ui/Editor";
import { filtrarQuestoes, useStore } from "@/store/useStore";
import type { Status } from "@/types";

export const Route = createFileRoute("/revisar")({
  head: () => ({
    meta: [
      { title: "Revisar questões — Triagem Caderno" },
      { name: "description", content: "Revise e corrija as questões extraídas, uma por vez." },
      { property: "og:title", content: "Revisar questões — Triagem Caderno" },
      { property: "og:description", content: "Revise e corrija as questões extraídas, uma por vez." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Revisar,
});

const FILTROS: (Status | "TODAS")[] = ["TODAS", "OK", ...(Object.keys(ROTULO).filter((k) => k !== "OK") as Status[])];
const LETRAS = ["A", "B", "C", "D", "E"];

function Revisar() {
  const { questoes, filtro, busca, indice, editandoUid, setFiltro, setBusca, setIndice, setEditando, descartarQuestao } = useStore();
  const lista = useMemo(() => filtrarQuestoes(questoes, filtro, busca), [questoes, filtro, busca]);
  const i = Math.min(indice, Math.max(0, lista.length - 1));
  const q = lista[i];
  const editando = !!q && editandoUid === q.uid;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo && /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return;
      if (e.key === "ArrowLeft") setIndice(Math.max(0, i - 1));
      if (e.key === "ArrowRight") setIndice(Math.min(lista.length - 1, i + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, lista.length, setIndice]);

  if (!questoes.length) {
    return (
      <Card className="text-center">
        <p className="text-muted">Nenhuma questão ainda. Envie um arquivo na aba <Link to="/" className="text-ink underline underline-offset-4">Enviar</Link>.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            aria-label="Buscar no texto"
            placeholder="Buscar no texto…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-12 w-full rounded-btn border border-line bg-card pl-9 pr-3 text-ink placeholder:text-muted"
          />
        </label>
        <select
          aria-label="Filtrar por status"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as Status | "TODAS")}
          className="h-12 rounded-btn border border-line bg-card px-3 text-ink"
        >
          {FILTROS.map((f) => <option key={f} value={f}>{f === "TODAS" ? "Todos os status" : ROTULO[f]}</option>)}
        </select>
      </div>

      {!q ? (
        <Card><p className="text-muted">Nenhuma questão corresponde ao filtro.</p></Card>
      ) : editando ? (
        <Editor key={q.uid} q={q} onFechar={() => setEditando(null)} />
      ) : (
        <Card className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-3xl">Questão {q.numero}</h2>
              <span className="truncate text-xs text-muted">{q.arquivo} · p. {q.paginaIni}</span>
            </div>
            <Badges status={q.status} />
          </div>
          {q.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {q.tags.map((t, k) => <span key={k} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{t}</span>)}
            </div>
          )}
          <p className="whitespace-pre-line leading-relaxed text-ink">{q.enunciado || <em className="text-muted">(sem enunciado)</em>}</p>
          <ol className="space-y-2">
            {q.alternativas.map((a, k) => (
              <li
                key={k}
                className={cn(
                  "grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2 rounded-btn border border-line px-3 py-2.5",
                  q.resposta === LETRAS[k] && "border-brand bg-brand-soft",
                )}
              >
                <span className="font-semibold">{LETRAS[k]}</span>
                <span className="text-ink">{a}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">{q.area} · {q.dificuldade}{q.assunto ? ` · ${q.assunto}` : ""}</p>
          <div className="flex gap-2">
            <ChipOutline onClick={() => setEditando(q.uid)}>Editar</ChipOutline>
            <ChipOutline onClick={() => descartarQuestao(q.uid)}>
              {q.status.includes("DESCARTADA_MANUAL") ? "Reincluir" : "Descartar"}
            </ChipOutline>
          </div>
        </Card>
      )}

      <Pager
        atual={lista.length ? i + 1 : 0}
        total={lista.length}
        anterior={() => setIndice(Math.max(0, i - 1))}
        proxima={() => setIndice(Math.min(lista.length - 1, i + 1))}
      />
    </div>
  );
}
