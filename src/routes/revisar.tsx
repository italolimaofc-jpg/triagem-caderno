import { assuntosDaArea } from "@/core/catalogo";
import { useCatalogo } from "@/store/useCatalogo";
import { ListaSugestoes } from "@/ui/ListaSugestoes";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  component: Revisar,
});

function Revisar() {
  const questoes = useStore((s) => s.questoes);
  const config = useStore((s) => s.config);
  const catalogo = useCatalogo((s) => s.catalogo);
  const aplicarEdicao = useStore((s) => s.aplicarEdicaoLote);
  const removerQuestoes = useStore((s) => s.removerQuestoes);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [aberta, setAberta] = useState<string | null>(null);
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
          <li key={q.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <input
                type="checkbox"
                aria-label={`Selecionar questão ${q.numero ?? ""}`}
                checked={sel.has(q.id)}
                onChange={() => alternar(q.id)}
                className="mt-1"
              />
              <button
                className="min-w-0 text-left"
                onClick={() => setAberta(aberta === q.id ? null : q.id)}
              >
                <p className="text-xs text-zinc-400">
                  Questão {q.numero ?? "?"} · {q.area || "sem área"} · {q.assunto || "sem assunto"}
                </p>
                <p className="truncate text-sm">{q.enunciado}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {q.avisos.map((a) => (
                    <ChipAviso key={a} aviso={a} />
                  ))}
                </div>
              </button>
            </div>
            {aberta === q.id && (
              <div className="mt-3">
                <Editor questao={q} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
