import { Link } from "@tanstack/react-router";
import { AlertTriangle, Download, ListChecks, SlidersHorizontal, Upload } from "lucide-react";

const ABAS = [
  { to: "/", label: "Enviar", Icon: Upload },
  { to: "/revisar", label: "Revisar", Icon: ListChecks },
  { to: "/avisos", label: "Avisos", Icon: AlertTriangle },
  { to: "/config", label: "Config", Icon: SlidersHorizontal },
  { to: "/exportar", label: "Exportar", Icon: Download },
] as const;

export function TabBar() {
  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto grid h-16 max-w-[720px] grid-cols-5">
        {ABAS.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true }}
            className="flex flex-col items-center justify-center gap-1 text-muted hover:text-ink"
            activeProps={{ className: "!text-brand", "aria-current": "page" }}
          >
            <Icon className="size-5" strokeWidth={1.5} aria-hidden />
            <span className="text-[11px]">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Pager({ atual, total, anterior, proxima }: { atual: number; total: number; anterior: () => void; proxima: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-16 z-30 border-t border-line bg-card">
      <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-2">
        <button aria-label="Questão anterior" onClick={anterior} disabled={atual <= 1} className="size-12 text-2xl text-ink disabled:opacity-30">‹</button>
        <span className="text-sm text-ink">Questão {total ? atual : 0} de {total}</span>
        <button aria-label="Próxima questão" onClick={proxima} disabled={atual >= total} className="size-12 text-2xl text-ink disabled:opacity-30">›</button>
      </div>
    </div>
  );
}
