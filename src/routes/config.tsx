import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BtnPrimary, Card, Chip, ChipOutline } from "@/ui/base";
import { AREAS } from "@/ui/areas";
import { useStore } from "@/store/useStore";

export const Route = createFileRoute("/config")({
  head: () => ({
    meta: [
      { title: "Configurações — Triagem Caderno" },
      { name: "description", content: "Área, dificuldade, instituição, ano e dicionário de tags." },
      { property: "og:title", content: "Configurações — Triagem Caderno" },
      { property: "og:description", content: "Área, dificuldade, instituição, ano e dicionário de tags." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConfigPage,
});

const campo = "h-12 w-full rounded-btn border border-line bg-bg px-3 text-ink placeholder:text-muted";

function ConfigPage() {
  const config = useStore((s) => s.config);
  const setConfig = useStore((s) => s.setConfig);
  const reaplicar = useStore((s) => s.reaplicarConfig);
  const [pares, setPares] = useState<{ tag: string; area: string }[]>(() =>
    Object.entries(config.dicionarioArea).map(([tag, area]) => ({ tag, area })),
  );
  const [chaveDic, setChaveDic] = useState(config.dicionarioArea);
  if (chaveDic !== config.dicionarioArea) {
    // config reidratada do armazenamento depois da primeira renderização
    setChaveDic(config.dicionarioArea);
    setPares(Object.entries(config.dicionarioArea).map(([tag, area]) => ({ tag, area })));
  }

  const salvarDic = () => {
    const d: Record<string, string> = {};
    for (const p of pares) if (p.tag.trim() && p.area.trim()) d[p.tag.trim().toLowerCase()] = p.area.trim();
    setConfig({ dicionarioArea: d });
    toast("Dicionário salvo");
  };

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl">Config</h1>
      <Card className="space-y-5">
        <label className="block space-y-1.5">
          <span className="text-sm text-muted">Área padrão</span>
          <input className={campo} list="areas" value={config.areaPadrao} onChange={(e) => setConfig({ areaPadrao: e.target.value })} />
          <datalist id="areas">{AREAS.map((a) => <option key={a} value={a} />)}</datalist>
        </label>
        <div className="space-y-2">
          <span className="text-sm text-muted">Dificuldade padrão</span>
          <div className="flex gap-2">
            {(["Fácil", "Média", "Difícil"] as const).map((d) => (
              <Chip key={d} ativo={config.dificuldadePadrao === d} onClick={() => setConfig({ dificuldadePadrao: d })}>{d}</Chip>
            ))}
          </div>
        </div>
        <label className="block space-y-1.5">
          <span className="text-sm text-muted">Instituição (opcional)</span>
          <input className={campo} value={config.instituicaoPadrao ?? ""} onChange={(e) => setConfig({ instituicaoPadrao: e.target.value.trim() ? e.target.value : null })} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-muted">Ano (opcional)</span>
          <input
            className={campo}
            inputMode="numeric"
            value={config.anoPadrao ?? ""}
            onChange={(e) => {
              const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
              setConfig({ anoPadrao: Number.isFinite(n) ? n : null });
            }}
          />
        </label>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl">Dicionário tag → área</h2>
          <p className="text-sm text-muted">Se uma tag da questão estiver aqui, a área é preenchida automaticamente.</p>
        </div>
        {pares.map((p, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
            <input aria-label="Tag" placeholder="Tag" className={campo} value={p.tag} onChange={(e) => setPares((ps) => ps.map((x, k) => (k === i ? { ...x, tag: e.target.value } : x)))} />
            <input aria-label="Área" placeholder="Área" list="areas" className={campo} value={p.area} onChange={(e) => setPares((ps) => ps.map((x, k) => (k === i ? { ...x, area: e.target.value } : x)))} />
            <button aria-label="Remover par" onClick={() => setPares((ps) => ps.filter((_, k) => k !== i))} className="grid size-12 place-items-center text-muted hover:text-brand"><Trash2 className="size-4" /></button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <ChipOutline onClick={() => setPares((ps) => [...ps, { tag: "", area: "" }])} className="inline-flex items-center gap-1"><Plus className="size-4" /> Adicionar par</ChipOutline>
          <ChipOutline onClick={salvarDic}>Salvar dicionário</ChipOutline>
        </div>
      </Card>

      <BtnPrimary onClick={() => { reaplicar(); toast("Configurações reaplicadas às questões não editadas"); }}>
        Reaplicar às questões existentes
      </BtnPrimary>
    </div>
  );
}
