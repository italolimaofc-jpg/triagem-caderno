import { useRef, useState } from "react";
import { Merge, Plus, Scissors, Trash2 } from "lucide-react";
import { BtnPrimary, Card, Chip, ChipOutline } from "@/ui/base";
import { useStore } from "@/store/useStore";
import { AREAS } from "@/ui/areas";
import type { Dificuldade, Letra, Questao } from "@/types";

const LETRAS: Letra[] = ["A", "B", "C", "D", "E"];
const campo = "w-full rounded-btn border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted";

export function Editor({ q, onFechar }: { q: Questao; onFechar: () => void }) {
  const atualizar = useStore((s) => s.atualizarQuestao);
  const restaurar = useStore((s) => s.restaurarQuestao);
  const [enunciado, setEnunciado] = useState(q.enunciado);
  const [alts, setAlts] = useState<string[]>(q.alternativas);
  const [resposta, setResposta] = useState<Letra | null>(q.resposta);
  const [area, setArea] = useState(q.area);
  const [assunto, setAssunto] = useState(q.assunto);
  const [dif, setDif] = useState<Dificuldade>(q.dificuldade);
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);

  const setAlt = (i: number, v: string) => setAlts((a) => a.map((x, k) => (k === i ? v : x)));
  const dividir = (i: number) => {
    const el = refs.current[i];
    const pos = el?.selectionStart ?? 0;
    const t = alts[i] ?? "";
    if (alts.length >= 5 || pos <= 0 || pos >= t.length) return;
    setAlts((a) => [...a.slice(0, i), t.slice(0, pos).trim(), t.slice(pos).trim(), ...a.slice(i + 1)]);
  };
  const juntar = (i: number) => {
    if (i === 0) return;
    setAlts((a) => [...a.slice(0, i - 1), `${a[i - 1] ?? ""} ${a[i] ?? ""}`.trim(), ...a.slice(i + 1)]);
  };
  const remover = (i: number) => setAlts((a) => a.filter((_, k) => k !== i));

  const salvar = () => {
    const r = resposta && LETRAS.indexOf(resposta) < alts.length ? resposta : null;
    atualizar(q.uid, { enunciado: enunciado.trim(), alternativas: alts.map((a) => a.trim()), resposta: r, area, assunto, dificuldade: dif });
    onFechar();
  };

  return (
    <Card className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl">Editar questão {q.numero}</h2>
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm text-muted">Enunciado</span>
        <textarea className={`${campo} min-h-40 leading-relaxed`} value={enunciado} onChange={(e) => setEnunciado(e.target.value)} />
      </label>

      <div className="space-y-3">
        <span className="text-sm text-muted">Alternativas</span>
        {alts.map((a, i) => (
          <div key={i} className="space-y-1.5">
            <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
              <span className="pt-2 font-semibold text-ink">{LETRAS[i]}</span>
              <textarea
                aria-label={`Alternativa ${LETRAS[i]}`}
                ref={(el) => { refs.current[i] = el; }}
                className={`${campo} min-h-16`}
                value={a}
                onChange={(e) => setAlt(i, e.target.value)}
              />
            </div>
            <div className="flex gap-1 pl-10">
              <button aria-label={`Dividir alternativa ${LETRAS[i]} no cursor`} title="Dividir no cursor" onClick={() => dividir(i)} disabled={alts.length >= 5} className="grid size-11 place-items-center rounded-btn text-muted hover:text-ink disabled:opacity-30"><Scissors className="size-4" /></button>
              <button aria-label={`Juntar alternativa ${LETRAS[i]} com a anterior`} title="Juntar com a anterior" onClick={() => juntar(i)} disabled={i === 0} className="grid size-11 place-items-center rounded-btn text-muted hover:text-ink disabled:opacity-30"><Merge className="size-4" /></button>
              <button aria-label={`Remover alternativa ${LETRAS[i]}`} title="Remover" onClick={() => remover(i)} className="grid size-11 place-items-center rounded-btn text-muted hover:text-brand"><Trash2 className="size-4" /></button>
            </div>
          </div>
        ))}
        {alts.length < 5 && (
          <ChipOutline onClick={() => setAlts((a) => [...a, ""])} className="inline-flex items-center gap-1 text-sm"><Plus className="size-4" /> Adicionar alternativa</ChipOutline>
        )}
      </div>

      <div className="space-y-2">
        <span className="text-sm text-muted">Resposta</span>
        <div className="flex flex-wrap gap-2">
          {LETRAS.slice(0, Math.max(alts.length, 1)).map((l) => (
            <Chip key={l} ativo={resposta === l} onClick={() => setResposta(l)} className="w-12 px-0">{l}</Chip>
          ))}
          <Chip ativo={resposta === null} onClick={() => setResposta(null)}>Nenhuma</Chip>
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm text-muted">Área</span>
        <input className={campo} list="areas-editor" value={area} onChange={(e) => setArea(e.target.value)} />
        <datalist id="areas-editor">{AREAS.map((a) => <option key={a} value={a} />)}</datalist>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-muted">Assunto</span>
        <input className={campo} value={assunto} onChange={(e) => setAssunto(e.target.value)} />
      </label>
      <div className="space-y-2">
        <span className="text-sm text-muted">Dificuldade</span>
        <div className="flex gap-2">
          {(["Fácil", "Média", "Difícil"] as const).map((d) => <Chip key={d} ativo={dif === d} onClick={() => setDif(d)}>{d}</Chip>)}
        </div>
      </div>

      <BtnPrimary onClick={salvar}>Salvar</BtnPrimary>
      <div className="flex flex-wrap gap-2">
        <ChipOutline onClick={onFechar}>Cancelar</ChipOutline>
        {q.editada && <ChipOutline onClick={() => { restaurar(q.uid); onFechar(); }}>Restaurar original</ChipOutline>}
      </div>
    </Card>
  );
}
