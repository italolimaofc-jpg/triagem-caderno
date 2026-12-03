import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { BookOpenCheck, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/store/useStore";
type Status = string;

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <BookOpenCheck className="size-6 text-brand" strokeWidth={1.75} aria-hidden />
      <span className="font-serif text-2xl text-ink">
        Triagem Caderno<span className="text-brand">.</span>
      </span>
    </div>
  );
}

export function useSeletorArquivos() {
  const ref = useRef<HTMLInputElement>(null);
  const importar = useStore((s) => s.importar);
  const adicionar = async (fs: File[]) => { for (const f of fs) await importar(f); };
  const input = (
    <input
      ref={ref}
      type="file"
      accept=".pdf,.md,.markdown"
      multiple
      className="hidden"
      data-testid="input-arquivo"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length) void adicionar(files);
      }}
    />
  );
  return { abrir: () => ref.current?.click(), input };
}

export function Header() {
  const { abrir, input } = useSeletorArquivos();
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-16 max-w-[720px] items-center justify-between gap-3 px-4">
        <Logo />
        <button
          onClick={abrir}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          <Plus className="size-4" aria-hidden /> Arquivo
        </button>
        {input}
      </div>
    </header>
  );
}

export function Hero() {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-5xl leading-[1.05] text-ink">
        Seu PDF bruto,
        <br />
        <em className="text-brand">pronto para o Caderno.</em>
      </h1>
      <p className="text-muted">Envie um arquivo com questões e receba o JSON padronizado.</p>
    </div>
  );
}

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border border-line bg-card p-5", className)} {...p}>{children}</div>;
}

export function BtnPrimary({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "h-14 w-full rounded-btn bg-brand font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...p}
    />
  );
}

export function ChipOutline({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn("h-12 rounded-full border border-line px-5 text-ink hover:border-muted disabled:opacity-40", className)} {...p} />;
}

export function ChipActive({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn("h-12 rounded-full bg-brand px-5 text-white", className)} {...p} />;
}

export function Chip({ ativo, ...p }: { ativo: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return ativo ? <ChipActive aria-pressed {...p} /> : <ChipOutline aria-pressed={false} {...p} />;
}

export function LinkSub({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn("min-h-11 text-left text-sm text-muted underline underline-offset-4 hover:text-ink disabled:opacity-40", className)} {...p} />;
}

export const ROTULO: Record<Status, string> = {
  OK: "Pronta",
  SEM_GABARITO: "Sem gabarito",
  ANULADA: "Anulada",
  GABARITO_INVALIDO: "Gabarito inválido",
  ALT_FALTANDO: "Menos de 5 alternativas",
  REF_IMAGEM: "Cita imagem",
  NUM_DUPLICADO: "Número duplicado",
  FORA_DE_ORDEM: "Fora de ordem",
  DESCARTADA_SEM_ENUNCIADO: "Sem enunciado",
  DESCARTADA_SEM_ALTERNATIVAS: "Alternativas insuficientes",
  DESCARTADA_MANUAL: "Descartada manualmente",
};

export function StatusBadge({ status }: { status: Status }) {
  const cor = status === "OK"
    ? "border-ok/40 bg-ok/10 text-ok"
    : status.startsWith("DESCARTADA_")
      ? "border-brand/40 bg-brand-soft text-brand"
      : "border-warn/40 bg-warn/10 text-warn";
  return <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", cor)}>{ROTULO[status]}</span>;
}

export function Badges({ status }: { status: Status[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {status.length ? status.map((s) => <StatusBadge key={s} status={s} />) : <StatusBadge status="OK" />}
    </div>
  );
}
