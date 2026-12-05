import { PainelGabarito } from "@/ui/PainelGabarito";
import { numerarLotes, rotuloFonte } from "@/core/fontes";
import { PainelFonte } from "@/ui/PainelFonte";
import { assuntosDaArea } from "@/core/catalogo";
import { useCatalogo } from "@/store/useCatalogo";
import { ListaSugestoes } from "@/ui/ListaSugestoes";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { prepararEdicaoLote, valoresPadrao } from "@/core/edicaoLote";
import { useStore } from "@/store/useStore";
import { DIFICULDADES, TIPOS_QUESTAO, type Dificuldade, type TipoQuestao } from "@/types";
import { CLASSE_BOTAO, CLASSE_INPUT, ChipAviso, Editor } from "@/ui/Editor";

export const Route = createFileRoute("/revisar")({
  head: () => ({
    meta: [
      { title: "Revisar questões — Triagem Caderno" },
      { name: "description", content: "Revise, corrija e edite em lote as questões extraídas." },
      { property: "og:title", content: "Revisar questões — Triagem Caderno" },
      {
        property: "og:description",
        content: "Revise, corrija e edite em lote as questões extraídas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (
    busca: Record<string, unknown>,
  ): { questao?: string; fonte?: boolean; pagina?: number } => ({
    questao: typeof busca["questao"] === "string" ? busca["questao"] : undefined,
    fonte: busca["fonte"] === true ? true : undefined,
    pagina:
      typeof busca["pagina"] === "number" &&
      Number.isSafeInteger(busca["pagina"]) &&
      busca["pagina"] > 0
        ? busca["pagina"]
        : undefined,
  }),
  component: PaginaRevisar,
});

function PaginaRevisar() {
  const { questao, fonte, pagina } = Route.useSearch();
  return (
    <Revisar
      key={`${questao ?? ""}-${!!fonte}-${pagina ?? ""}`}
      questaoInicial={questao}
      mostrarFonte={fonte}
      paginaInicial={pagina}
    />
  );
}

export function Revisar({
  questaoInicial,
  mostrarFonte,
  paginaInicial,
}: {
  questaoInicial?: string;
  mostrarFonte?: boolean;
  paginaInicial?: number;
}) {
  const questoes = useStore((s) => s.questoes);
  const config = useStore((s) => s.config);
  const catalogo = useCatalogo((s) => s.catalogo);
  const aplicarEdicao = useStore((s) => s.aplicarEdicaoLote);
  const removerQuestoes = useStore((s) => s.removerQuestoes);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [aberta, setAberta] = useState<string | null>(questaoInicial ?? null);
  const [aba, setAba] = useState<"questao" | "fonte">(mostrarFonte ? "fonte" : "questao");
  const questaoEncontrada = questoes.some((q) => q.id === questaoInicial);
  useEffect(() => {
    if (!questaoInicial || !questaoEncontrada) return;
    const quadro = requestAnimationFrame(() => {
      document.getElementById(`questao-${questaoInicial}`)?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(quadro);
  }, [questaoInicial, questaoEncontrada]);
  const [campos, setCampos] = useState<
    Partial<{
      area: string;
      assunto: string;
      instituicao: string;
      ano: string;
      dificuldade: Dificuldade;
      tipo: "" | TipoQuestao;
    }>
  >({});
  const [sobrescrever, setSobrescrever] = useState(false);
  const [resultado, setResultado] = useState("");
  const lote = {
    ...valoresPadrao(config),
    ano: config.anoPadrao?.toString() ?? "",
    dificuldade: "" as Dificuldade,
    tipo: "" as "" | TipoQuestao,
    ...campos,
  };
  const sugestoes = {
    area: catalogo.areas.map((item) => item.nome),
    assunto: assuntosDaArea(catalogo, lote.area)?.map((item) => item.nome) ?? [],
    instituicao: catalogo.instituicoes.map((item) => item.nome),
    ano: [],
  };
  const ano = lote.ano.trim() ? Number(lote.ano) : null;
  const anoInvalido = ano !== null && (!Number.isInteger(ano) || ano < 1990 || ano > 2026);
  const metadados = { area: lote.area, assunto: lote.assunto, instituicao: lote.instituicao, ano };
  const edicaoSelecionadas = {
    ...metadados,
    dificuldade: lote.dificuldade,
    tipo: lote.tipo || undefined,
  };

  const lotes = useMemo(() => numerarLotes(questoes), [questoes]);

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return t
      ? questoes.filter((q) =>
          `${q.numero ?? ""} ${q.enunciado} ${q.area} ${q.assunto}`.toLowerCase().includes(t),
        )
      : questoes;
  }, [questoes, busca]);

  const alternar = (id: string) =>
    setSel((atual) => {
      const nova = new Set(atual);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });
  const todas = lista.length > 0 && lista.every((q) => sel.has(q.id));
  const ids = questoes.filter((q) => sel.has(q.id)).map((q) => q.id);
  const totalLote = prepararEdicaoLote(catalogo, questoes, metadados, sobrescrever).size;
  const totalSelecionadas = prepararEdicaoLote(
    catalogo,
    questoes,
    edicaoSelecionadas,
    sobrescrever,
    sel,
  ).size;

  const aplicar = (selecionadas: boolean) => {
    if (anoInvalido) return;
    const total = selecionadas ? totalSelecionadas : totalLote;
    aplicarEdicao(
      selecionadas ? edicaoSelecionadas : metadados,
      sobrescrever,
      selecionadas ? sel : undefined,
    );
    setResultado(`${total} questão(ões) atualizada(s).`);
  };

  if (!questoes.length)
    return (
      <p className="text-sm text-muted">
        Nenhuma questão carregada. Envie um arquivo na aba Enviar.
      </p>
    );

  return (
    <div className="space-y-4 pb-24">
      <h1 className="font-serif text-4xl">Revisar</h1>
      <PainelGabarito />
      <input
        className={CLASSE_INPUT}
        placeholder="Buscar por número, texto, área ou assunto"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={todas}
          onChange={() => setSel(todas ? new Set() : new Set(lista.map((q) => q.id)))}
        />
        Selecionar todas ({lista.length})
      </label>

      <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
        <h2 className="text-sm font-medium">Edição em lote · {ids.length} selecionadas</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["area", "Área"],
              ["assunto", "Assunto"],
              ["instituicao", "Instituição"],
              ["ano", "Ano"],
            ] as const
          ).map(([campo, rotulo]) => (
            <label key={campo} className="min-w-0 text-sm">
              {rotulo}
              <input
                className={CLASSE_INPUT}
                list={campo === "ano" ? undefined : `lote-${campo}`}
                inputMode={campo === "ano" ? "numeric" : undefined}
                value={lote[campo]}
                onChange={(e) => setCampos({ ...campos, [campo]: e.target.value })}
              />
              {campo !== "ano" && (
                <ListaSugestoes id={`lote-${campo}`} valores={sugestoes[campo]} />
              )}
            </label>
          ))}
        </div>
        {anoInvalido && (
          <p role="alert" className="text-sm text-red-300">
            Informe um ano inteiro entre 1990 e 2026.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sobrescrever}
            onChange={(e) => setSobrescrever(e.target.checked)}
          />
          Sobrescrever área, assunto, instituição e ano já preenchidos
        </label>
        {ids.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              aria-label="Dificuldade das selecionadas"
              className={CLASSE_INPUT}
              value={lote.dificuldade}
              onChange={(e) => setCampos({ ...campos, dificuldade: e.target.value as Dificuldade })}
            >
              <option value="">Dificuldade das selecionadas (manter)</option>
              {DIFICULDADES.filter((d) => d.valor).map((d) => (
                <option key={d.valor} value={d.valor}>
                  {d.rotulo}
                </option>
              ))}
            </select>
            <select
              aria-label="Tipo de questão em lote"
              className={CLASSE_INPUT}
              value={lote.tipo}
              onChange={(e) => setCampos({ ...campos, tipo: e.target.value as "" | TipoQuestao })}
            >
              <option value="">Tipo das selecionadas (manter)</option>
              {TIPOS_QUESTAO.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className={CLASSE_BOTAO}
            disabled={anoInvalido || !totalLote}
            onClick={() => aplicar(false)}
          >
            Aplicar a este lote ({totalLote})
          </button>
          <button
            className={CLASSE_BOTAO}
            disabled={anoInvalido || !totalSelecionadas}
            onClick={() => aplicar(true)}
          >
            Aplicar às selecionadas ({totalSelecionadas})
          </button>
          {ids.length > 0 && (
            <>
              <button
                className={CLASSE_BOTAO}
                onClick={() => {
                  removerQuestoes(ids);
                  setSel(new Set());
                }}
              >
                Remover selecionadas
              </button>
              <button className={CLASSE_BOTAO} onClick={() => setSel(new Set())}>
                Limpar seleção
              </button>
            </>
          )}
        </div>
        <p role="status" className="text-sm text-zinc-400">
          {resultado}
        </p>
      </section>

      <ul className="space-y-2">
        {lista.map((q) => (
          <li
            key={q.id}
            id={`questao-${q.id}`}
            className="scroll-mt-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"
          >
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <input
                type="checkbox"
                aria-label={`Selecionar questão ${q.numero ?? ""}${
                  q.fonte && lotes.size > 1 ? `, lote ${lotes.get(q.fonte.loteId)}` : ""
                }`}
                checked={sel.has(q.id)}
                onChange={() => alternar(q.id)}
                className="mt-1"
              />
              <button
                className="min-w-0 text-left"
                aria-expanded={aberta === q.id}
                onClick={() => {
                  setAberta(aberta === q.id ? null : q.id);
                  setAba("questao");
                }}
              >
                <p className="text-xs text-zinc-400">
                  Questão {q.numero ?? "?"} · {q.area || "sem área"} · {q.assunto || "sem assunto"}
                </p>
                <p className="truncate text-sm">{q.enunciado}</p>
                {q.fonte && (
                  <p className="truncate text-xs text-zinc-400">{rotuloFonte(q, lotes)}</p>
                )}
                <div className="mt-1 flex flex-wrap gap-1">
                  {q.avisos.map((a) => (
                    <ChipAviso key={a} aviso={a} />
                  ))}
                </div>
              </button>
            </div>
            {aberta === q.id && (
              <div className="mt-3 space-y-2">
                <div role="group" aria-label="Painéis de revisão" className="flex gap-2 lg:hidden">
                  <button
                    type="button"
                    className={
                      CLASSE_BOTAO + " aria-pressed:border-red-500 aria-pressed:text-red-300"
                    }
                    aria-pressed={aba === "questao"}
                    onClick={() => setAba("questao")}
                  >
                    Questão
                  </button>
                  <button
                    type="button"
                    className={
                      CLASSE_BOTAO + " aria-pressed:border-red-500 aria-pressed:text-red-300"
                    }
                    aria-pressed={aba === "fonte"}
                    onClick={() => setAba("fonte")}
                  >
                    Fonte
                  </button>
                </div>
                <div className="grid min-w-0 gap-3 lg:grid-cols-2">
                  <div className={aba === "questao" ? "min-w-0" : "hidden min-w-0 lg:block"}>
                    <Editor questao={q} />
                  </div>
                  <div className={aba === "fonte" ? "min-w-0" : "hidden min-w-0 lg:block"}>
                    <PainelFonte
                      questao={q}
                      paginaInicial={q.id === questaoInicial ? paginaInicial : undefined}
                    />
                  </div>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
