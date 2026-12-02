import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { BtnPrimary, Card, ChipActive, ChipOutline, Hero, LinkSub, useSeletorArquivos } from "@/ui/base";
import { useStore } from "@/store/useStore";
import { ehDescartada } from "@/core/status";
import { paraExport, validarExport } from "@/core/exportar";
import { baixarJson, copiarTexto } from "@/lib/arquivo";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Enviar arquivos — Triagem Caderno" },
      { name: "description", content: "Envie PDF ou Markdown de questões e receba o JSON padronizado para o Caderno." },
      { property: "og:title", content: "Triagem Caderno" },
      { property: "og:description", content: "Envie PDF ou Markdown de questões e receba o JSON padronizado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Enviar,
});

function Enviar() {
  const { abrir, input } = useSeletorArquivos();
  const { questoes, arquivos, processando, erro, adicionarArquivos, limparTudo } = useStore();
  const [arrastando, setArrastando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const descartadas = questoes.filter(ehDescartada).length;
  const avisos = questoes.filter((q) => !ehDescartada(q) && q.status.length).length;
  const exportado = useMemo(() => paraExport(questoes), [questoes]);
  const valido = exportado.length > 0 && validarExport(exportado).length === 0;
  const json = () => JSON.stringify(exportado, null, 2);
  const pct = processando?.p && processando.total ? (processando.p / processando.total) * 100 : processando ? 15 : 0;

  return (
    <div className="space-y-6">
      <Hero />
      <Card
        className={cn("space-y-5 transition-colors", arrastando && "border-brand bg-brand-soft")}
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          const files = Array.from(e.dataTransfer.files);
          if (files.length) void adicionarArquivos(files);
        }}
      >
        <BtnPrimary onClick={abrir} disabled={!!processando}>Enviar PDF ou Markdown</BtnPrimary>
        {input}
        <div className="flex gap-2">
          <ChipActive tabIndex={-1} className="pointer-events-none">PDF</ChipActive>
          <ChipOutline tabIndex={-1} className="pointer-events-none">Markdown</ChipOutline>
        </div>
        <p className="text-xs text-muted">Ou arraste os arquivos para este quadro. Nada sai do seu navegador.</p>

        {processando && (
          <div className="space-y-2" role="status">
            <div className="h-1 w-full overflow-hidden rounded-full bg-line">
              <div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm text-ink">
              {processando.etapa}
              {processando.p !== undefined && processando.total !== undefined && ` ${processando.p}/${processando.total}`}
            </p>
          </div>
        )}

        <p className="text-sm text-muted" data-testid="contadores">
          {questoes.length} questões · {avisos} avisos · {descartadas} descartadas
        </p>

        <div className="flex flex-col items-start">
          <LinkSub disabled={!valido} onClick={() => void copiarTexto(json())}>Copiar JSON</LinkSub>
          <LinkSub disabled={!valido} onClick={() => baixarJson(json())}>Baixar .json</LinkSub>
          <LinkSub disabled={!questoes.length} onClick={() => setConfirmar(true)}>Limpar tudo</LinkSub>
        </div>
      </Card>

      {erro && (
        <Card className="border-brand" role="alert">
          <p className="text-sm text-ink">{erro}</p>
        </Card>
      )}

      {arquivos.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-serif text-xl">Arquivos processados</h2>
          {arquivos.map((a) => (
            <Card key={a.nome} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-4">
              <FileText className="size-5 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">{a.nome}</p>
                <p className="text-xs text-muted">
                  {a.total} questões ·{" "}
                  <span className={a.temGabarito ? "text-ok" : "text-warn"}>
                    {a.temGabarito ? "Gabarito identificado" : "Sem gabarito"}
                  </span>
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent className="border-line bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar tudo?</AlertDialogTitle>
            <AlertDialogDescription>Todas as questões e arquivos processados serão apagados. As configurações são mantidas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-brand text-white hover:bg-brand-hover" onClick={limparTudo}>Limpar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
