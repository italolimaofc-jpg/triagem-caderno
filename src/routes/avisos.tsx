import { numerarLotes, rotuloFonte } from "../core/fontes";
import { paginaDaPendencia } from "../core/exportacao";
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { AVISOS_PERSISTENTES, DESCRICAO_AVISO, ROTULO_AVISO } from '../core/status';
import { useStore } from '../store/useStore';
import { TODOS_AVISOS, type Aviso } from '../types';
import { AlertaConflitoArea, CLASSE_BOTAO, CLASSE_INPUT, ChipAviso, Editor } from '../ui/Editor';

export const Route = createFileRoute('/avisos')({
  head: () => ({ meta: [
    { title: 'Avisos de extração — Triagem Caderno' },
    { name: 'description', content: 'Confira os avisos das questões e resolva conflitos de classificação.' },
    { property: 'og:title', content: 'Avisos de extração — Triagem Caderno' },
    { property: 'og:description', content: 'Confira os avisos das questões e resolva conflitos de classificação.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: PaginaAvisos,
});

function PaginaAvisos() {
  const questoes = useStore((s) => s.questoes);
  const lotes = numerarLotes(questoes);
  const removerAviso = useStore((s) => s.removerAviso);
  const [filtro, setFiltro] = useState<Aviso | 'TODOS'>('TODOS');
  const [abertas, setAbertas] = useState<Set<string>>(new Set());

  const contagem = useMemo(() => {
    const c = {} as Record<Aviso, number>;
    for (const a of TODOS_AVISOS) c[a] = 0;
    for (const q of questoes) for (const a of q.avisos) c[a] += 1;
    return c;
  }, [questoes]);

  const comAvisos = useMemo(
    () => questoes.filter((q) => q.avisos.length > 0 && (filtro === 'TODOS' || q.avisos.includes(filtro))),
    [questoes, filtro],
  );

  const alternar = (id: string) =>
    setAbertas((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 text-zinc-100">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl italic">Avisos</h1>
          <p className="text-sm text-zinc-400">
            {comAvisos.length} questão(ões) com avisos
            {filtro !== 'TODOS' ? ` · filtro: ${ROTULO_AVISO[filtro]}` : ''}
          </p>
        </div>
        <Link to="/" className={CLASSE_BOTAO}>
          ← Início
        </Link>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="filtro-aviso" className="text-xs uppercase tracking-wide text-zinc-400">
          Filtrar
        </label>
        <select
          id="filtro-aviso"
          className={CLASSE_INPUT + ' sm:!w-72'}
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as Aviso | 'TODOS')}
        >
          <option value="TODOS">Todos os avisos</option>
          {TODOS_AVISOS.map((a) => (
            <option key={a} value={a}>
              {ROTULO_AVISO[a]} ({contagem[a]})
            </option>
          ))}
        </select>
      </div>

      {comAvisos.length === 0 && (
        <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-300">
          ✓ Nenhum aviso pendente.
        </p>
      )}

      <ul className="space-y-3">
        {comAvisos.map((q) => {
          const aberta = abertas.has(q.id);
          return (
            <li key={q.id} className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-serif text-lg italic">
                  Questão {q.numero ?? 's/n'}
                  <span className="ml-2 text-xs not-italic text-zinc-400">{q.area || 'sem área'}</span>
                </p>
                <div className="flex flex-wrap gap-1">
                  {q.avisos.map((a) => (
                    <ChipAviso key={a} aviso={a} />
                  ))}
                </div>
              </div>

              {q.fonte && (
                <p className="break-all text-xs text-zinc-400">{rotuloFonte(q, lotes)}</p>
              )}
              <p className="line-clamp-3 text-sm text-zinc-300">{q.enunciado}</p>

              <AlertaConflitoArea questao={q} />

              <ul className="space-y-1 text-xs text-zinc-400">
                {q.avisos
                  .filter((a) => a !== 'CONFLITO_AREA')
                  .map((a) => (
                    <li key={a} className="flex flex-wrap items-center gap-2">
                      <span>• {DESCRICAO_AVISO[a]}</span>
                      {AVISOS_PERSISTENTES.includes(a) && (
                        <button
                          type="button"
                          className="underline hover:text-red-400"
                          onClick={() => removerAviso(q.id, a)}
                        >
                          Ignorar aviso
                        </button>
                      )}
                    </li>
                  ))}
              </ul>

              <button type="button" className={CLASSE_BOTAO} onClick={() => alternar(q.id)}>
                {aberta ? 'Fechar editor' : 'Editar questão'}
              </button>
              {q.fonte && (
                <Link
                  to="/revisar"
                  search={{ questao: q.id, fonte: true, pagina: paginaDaPendencia(q) }}
                  className={CLASSE_BOTAO}
                >
                  Abrir fonte
                </Link>
              )}
              {aberta && <Editor questao={q} />}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
