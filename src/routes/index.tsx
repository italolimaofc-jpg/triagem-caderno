import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState, type DragEvent } from 'react';
import { useStore } from '../store/useStore';
import { CLASSE_BOTAO } from '../ui/Editor';
import { PainelAuditoria } from '../ui/PainelAuditoria';
import { PromptIa } from '../ui/PromptIa';
import { Button } from '../components/ui/button';
import { Progress } from '../components/ui/progress';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'Enviar questões — Triagem Caderno' },
    { name: 'description', content: 'Extraia questões de PDF ou Markdown no navegador para o JSON do Caderno.' },
    { property: 'og:title', content: 'Enviar questões — Triagem Caderno' },
    { property: 'og:description', content: 'Extraia questões de PDF ou Markdown no navegador para o JSON do Caderno.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: PaginaInicial,
});

function PaginaInicial() {
  const inputRef = useRef<HTMLInputElement>(null);
  const rascunhoRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [manterQuestoes, setManterQuestoes] = useState(false);

  const questoes = useStore((s) => s.questoes);
  const arquivoAtual = useStore((s) => s.arquivoAtual);
  const paginasSemTexto = useStore((s) => s.paginasSemTexto);
  const processando = useStore((s) => s.processando);
  const erro = useStore((s) => s.erro);
  const erroRascunho = useStore((s) => s.erroRascunho);
  const erroEscaneado = useStore((s) => s.erroEscaneado);
  const importar = useStore((s) => s.importar);
  const reabrirRascunho = useStore((s) => s.reabrirRascunho);
  const limparTudo = useStore((s) => s.limparTudo);
  const ocrProgresso = useStore((s) => s.ocrProgresso);
  const arquivoEscaneado = useStore((s) => s.arquivoEscaneado);
  const executarOcr = useStore((s) => s.executarOcr);
  const cancelarOcr = useStore((s) => s.cancelarOcr);

  const enviar = (arquivos: FileList | null) => {
    const arquivo = arquivos?.[0];
    if (!arquivo || processando) return;
    if (arquivo.name.toLowerCase().endsWith(".json")) {
      void reabrirRascunho(arquivo, () =>
        window.confirm("Substituir as questões e configurações do lote atual pelo rascunho?"),
      );
    } else {
      if (
        questoes.length &&
        !manterQuestoes &&
        !window.confirm("Substituir as questões atuais por este arquivo?")
      )
        return;
      void importar(arquivo, !manterQuestoes);
    }
  };

  const aoSoltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setArrastando(false);
    enviar(e.dataTransfer.files);
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 text-zinc-100">
      <header>
        <h1 className="font-serif text-4xl">
          Triagem <em className="text-red-500">Caderno</em>
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Extraia questões de PDF ou Markdown para o JSON do Caderno tudo no seu navegador, sem IA.
        </p>
      </header>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={aoSoltar}
        className={
          'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition ' +
          (arrastando ? 'border-red-500 bg-red-500/10' : 'border-zinc-700 bg-zinc-900/40')
        }
      >
        <p className="text-lg">{processando ? 'Processando arquivo…' : 'Arraste um arquivo PDF, MD ou TXT aqui'}</p>
        <Button
          type="button"
          disabled={processando}
          onClick={() => inputRef.current?.click()}
        >
          Escolher arquivo
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.md,.markdown,.txt"
          className="hidden"
          disabled={processando}
          onChange={(e) => {
            enviar(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {questoes.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={manterQuestoes}
            disabled={processando}
            onChange={(e) => setManterQuestoes(e.target.checked)}
          />
          Manter as questões atuais ao adicionar outro arquivo
        </label>
      )}

      <div>
        <Button
          variant="outline"
          disabled={processando}
          onClick={() => rascunhoRef.current?.click()}
        >
          Reabrir rascunho do Triagem
        </Button>
        <input
          ref={rascunhoRef}
          type="file"
          accept=".json"
          aria-label="Arquivo de rascunho do Triagem"
          hidden
          disabled={processando}
          onChange={(e) => {
            enviar(e.target.files);
            e.target.value = "";
          }}
        />
        {erroRascunho && (
          <p role="alert" className="mt-2 text-sm text-red-300">
            {erroRascunho}
          </p>
        )}
      </div>

      {ocrProgresso?.ativo && (
        <section className="space-y-3" aria-live="polite">
          <Progress value={ocrProgresso.porcentagem} aria-label="Progresso do OCR" />
          <p className="text-sm text-foreground">
            Processando página {ocrProgresso.paginaAtual} de {ocrProgresso.totalPaginas} ({ocrProgresso.porcentagem}%)... Todo o reconhecimento é feito no seu navegador.
          </p>
          <Button variant="outline" onClick={cancelarOcr}>Cancelar OCR</Button>
        </section>
      )}

      {(erro || erroEscaneado) && !ocrProgresso?.ativo && (
        <div role="alert" className="rounded-lg border border-red-500/60 bg-red-500/10 p-4">
          <p className="font-semibold text-red-300">
            {erroEscaneado ? 'PDF escaneado detectado' : 'Não foi possível processar o arquivo'}
          </p>
          <p className="mt-1 text-sm text-zinc-200">{erro ?? 'O reconhecimento foi cancelado. Você pode tentar novamente.'}</p>
          {erroEscaneado && (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-muted-foreground">
                No primeiro uso, os arquivos do OCR são baixados da internet. O PDF não é enviado a lugar nenhum.
              </p>
              <Button className="h-auto min-h-9 whitespace-normal text-center" disabled={processando || !arquivoEscaneado}
                onClick={() => { if (arquivoEscaneado) void executarOcr(arquivoEscaneado); }}>
                Iniciar Reconhecimento OCR no Navegador
              </Button>
            </div>
          )}
        </div>
      )}

      <PromptIa />

      {questoes.length > 0 && (
        <>
          <PainelAuditoria questoes={questoes} paginasSemTexto={paginasSemTexto} arquivo={arquivoAtual} />
          <div className="flex flex-wrap gap-2">
            <Link to="/exportar" className={CLASSE_BOTAO}>
              Exportar JSON
            </Link>
            <Link to="/config" className={CLASSE_BOTAO}>
              Configurações
            </Link>
            <Button
              type="button"
              className={CLASSE_BOTAO}
              onClick={() => {
                if (window.confirm('Apagar todas as questões carregadas?')) limparTudo();
              }}
            >
              Limpar tudo
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
