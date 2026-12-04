import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useStore } from "@/store/useStore";
import { DIFICULDADES, TIPOS_QUESTAO, type Dificuldade, type TipoQuestao } from "@/types";
import { CLASSE_BOTAO, CLASSE_INPUT, ChipAviso, Editor } from "@/ui/Editor";

export const Route = createFileRoute("/revisar")({
  head: () => ({
    meta: [
      { title: "Revisar questões — Triagem Caderno" },
      { name: "description", content: "Revise, corrija e edite em lote as questões extraídas." },
      { property: "og:title", content: "Revisar questões — Triagem Caderno" },
      { property: "og:description", content: "Revise, corrija e edite em lote as questões extraídas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Revisar,
});

function Revisar() {
  const questoes = useStore((s) => s.questoes);
  const atualizarQuestoes = useStore((s) => s.atualizarQuestoes);
  const removerQuestoes = useStore((s) => s.removerQuestoes);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [aberta, setAberta] = useState<string | null>(null);
  const [lote, setLote] = useState({ area: "", assunto: "", instituicao: "", ano: "", dificuldade: "", tipo: "" as "" | TipoQuestao });

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return t ? questoes.filter((q) => `${q.numero ?? ""} ${q.enunciado} ${q.area} ${q.assunto}`.toLowerCase().includes(t)) : questoes;
  }, [questoes, busca]);

  const alternar = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const todas = lista.length > 0 && lista.every((q) => sel.has(q.id));
  const ids = [...sel];

  const aplicarLote = () => {
    const patch: Partial<import("@/types").Questao> = {};
    if (lote.area) patch.area = lote.area;
    if (lote.assunto) patch.assunto = lote.assunto;
    if (lote.instituicao) patch.instituicao = lote.instituicao;
    if (lote.ano) patch.ano = Number(lote.ano) || null;
    if (lote.dificuldade) patch.dificuldade = lote.dificuldade as Dificuldade;
    if (Object.keys(patch).length) atualizarQuestoes(ids, patch);
    if (lote.tipo) {
      const tipo = lote.tipo;
      const diferentes = questoes.filter((q) => sel.has(q.id) && q.tipo !== tipo).map((q) => q.id);
      if (diferentes.length) atualizarQuestoes(diferentes,
        tipo === "certo_errado" || tipo === "discursiva"
          ? { tipo, resposta: "", alternativas: [] }
          : { tipo, resposta: "" });
    }
  };

  if (!questoes.length) return <p className="text-sm text-muted">Nenhuma questão carregada. Envie um arquivo na aba Enviar.</p>;

  return (
    <div className="space-y-4 pb-24">
      <h1 className="font-serif text-4xl">Revisar</h1>
      <input className={CLASSE_INPUT} placeholder="Buscar por número, texto, área ou assunto" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={todas} onChange={() => setSel(todas ? new Set() : new Set(lista.map((q) => q.id)))} />
        Selecionar todas ({lista.length})
      </label>

      {sel.size > 0 && (
        <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
          <p className="text-sm font-medium">{sel.size} selecionada(s) — edição em lote</p>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <input className={CLASSE_INPUT} placeholder="Área" value={lote.area} onChange={(e) => setLote({ ...lote, area: e.target.value })} />
            <input className={CLASSE_INPUT} placeholder="Assunto" value={lote.assunto} onChange={(e) => setLote({ ...lote, assunto: e.target.value })} />
            <input className={CLASSE_INPUT} placeholder="Instituição" value={lote.instituicao} onChange={(e) => setLote({ ...lote, instituicao: e.target.value })} />
            <input className={CLASSE_INPUT} placeholder="Ano" inputMode="numeric" value={lote.ano} onChange={(e) => setLote({ ...lote, ano: e.target.value })} />
            <select className={CLASSE_INPUT} value={lote.dificuldade} onChange={(e) => setLote({ ...lote, dificuldade: e.target.value })}>
              <option value="">Dificuldade (manter)</option>
              {DIFICULDADES.filter((d) => d.valor).map((d) => <option key={d.valor} value={d.valor}>{d.rotulo}</option>)}
            </select>
            <select aria-label="Tipo de questão em lote" className={CLASSE_INPUT} value={lote.tipo} onChange={(e) => setLote({ ...lote, tipo: e.target.value as "" | TipoQuestao })}>
              <option value="">Tipo de questão (manter)</option>
              {TIPOS_QUESTAO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={CLASSE_BOTAO} onClick={aplicarLote}>Aplicar às selecionadas</button>
            <button className={CLASSE_BOTAO} onClick={() => { removerQuestoes(ids); setSel(new Set()); }}>Remover selecionadas</button>
            <button className={CLASSE_BOTAO} onClick={() => setSel(new Set())}>Limpar seleção</button>
          </div>
        </div>
      )}

      <ul className="space-y-2">
        {lista.map((q) => (
          <li key={q.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <input type="checkbox" aria-label={`Selecionar questão ${q.numero ?? ""}`} checked={sel.has(q.id)} onChange={() => alternar(q.id)} className="mt-1" />
              <button className="min-w-0 text-left" onClick={() => setAberta(aberta === q.id ? null : q.id)}>
                <p className="text-xs text-zinc-400">Questão {q.numero ?? "?"} · {q.area || "sem área"} · {q.assunto || "sem assunto"}</p>
                <p className="truncate text-sm">{q.enunciado}</p>
                <div className="mt-1 flex flex-wrap gap-1">{q.avisos.map((a) => <ChipAviso key={a} aviso={a} />)}</div>
              </button>
            </div>
            {aberta === q.id && <div className="mt-3"><Editor questao={q} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
