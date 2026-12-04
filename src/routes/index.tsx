import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState, type DragEvent } from 'react';
import { useStore } from '../store/useStore';
import { CLASSE_BOTAO } from '../ui/Editor';
import { PainelAuditoria } from '../ui/PainelAuditoria';
import { PromptIa } from '../ui/PromptIa';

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
  const [arrastando, setArrastando] = useState(false);

  const questoes = useStore((s) => s.questoes);
  const arquivoAtual = useStore((s) => s.arquivoAtual);
  const paginasSemTexto = useStore((s) => s.paginasSemTexto);
  const processando = useStore((s) => s.processando);
  const erro = useStore((s) => s.erro);
  const erroEscaneado = useStore((s) => s.erroEscaneado);
  const importar = useStore((s) => s.importar);
  const limparTudo = useStore((s) => s.limparTudo);

  const enviar = (arquivos: FileList | null) => {
    const arquivo = arquivos?.[0];
    if (arquivo) void importar(arquivo, true);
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
        <button
          type="button"
          disabled={processando}
          onClick={() => inputRef.current?.click()}
          className="rounded-md bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
        >
          Escolher arquivo
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.md,.markdown,.txt"
          className="hidden"
          onChange={(e) => {
            enviar(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {erro && (
        <div role="alert" className="rounded-lg border border-red-500/60 bg-red-500/10 p-4">
          <p className="font-semibold text-red-300">
            {erroEscaneado ? 'PDF escaneado detectado' : 'Não foi possível processar o arquivo'}
          </p>
          <p className="mt-1 text-sm text-zinc-200">{erro}</p>
          {erroEscaneado && (
            <p className="mt-2 text-sm text-zinc-400">
              Dica: converta o PDF com OCR (ou exporte-o como texto/Markdown) e envie novamente.
            </p>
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
            <button
              type="button"
              className={CLASSE_BOTAO}
              onClick={() => {
                if (window.confirm('Apagar todas as questões carregadas?')) limparTudo();
              }}
            >
              Limpar tudo
            </button>
          </div>
        </>
      )}
    </main>
  );
}
