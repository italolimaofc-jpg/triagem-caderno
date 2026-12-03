import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import { calcularAuditoria } from '../core/status';
import { TIPOS_QUESTAO, type Questao } from '../types';

interface Props {
  questoes: Questao[];
  paginasSemTexto?: number[];
  arquivo?: string | null;
}

const MAX_GAPS_VISIVEIS = 30;

function Metrica({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: 'ok' | 'alerta' }) {
  const cor =
    destaque === 'alerta' ? 'text-amber-300' : destaque === 'ok' ? 'text-emerald-300' : 'text-zinc-100';
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">{rotulo}</p>
      <p className={`mt-1 font-serif text-2xl ${cor}`}>{valor}</p>
    </div>
  );
}

export function PainelAuditoria({ questoes, paginasSemTexto = [], arquivo }: Props) {
  const a = useMemo(() => calcularAuditoria(questoes, paginasSemTexto), [questoes, paginasSemTexto]);
  if (a.total === 0) return null;

  const gapsVisiveis = a.gaps.slice(0, MAX_GAPS_VISIVEIS);
  const gabaritoCompleto = a.taxaGabarito === 100;

  return (
    <section
      aria-label="Auditoria do arquivo processado"
      className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
    >
      <header>
        <h2 className="font-serif text-2xl italic text-zinc-100">Auditoria do processamento</h2>
        {arquivo && <p className="text-sm text-zinc-400">Arquivo: {arquivo}</p>}
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metrica rotulo="Questões processadas" valor={String(a.total)} />
        <Metrica rotulo="Intervalo detectado" valor={a.intervalo} />
        <Metrica
          rotulo="Gabarito preenchido"
          valor={a.textoGabarito}
          destaque={a.taxaGabarito === null ? undefined : gabaritoCompleto ? 'ok' : 'alerta'}
        />
        <Metrica
          rotulo="Avisos pendentes"
          valor={String(a.comAvisos)}
          destaque={a.comAvisos === 0 ? 'ok' : 'alerta'}
        />
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-zinc-300">
        {TIPOS_QUESTAO.filter((t) => a.porTipo[t.valor] > 0).map((t) => (
          <span key={t.valor} className="rounded-full border border-zinc-700 px-2 py-0.5">
            {t.rotulo}: {a.porTipo[t.valor]}
          </span>
        ))}
      </div>

      {a.gaps.length > 0 ? (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
          <p className="text-sm font-semibold text-amber-300">
            Lacunas na numeração ({a.gaps.length})
          </p>
          <ul className="mt-1 list-inside list-disc text-sm text-zinc-200">
            {gapsVisiveis.map((n) => (
              <li key={n}>Possível questão não detectada: {n}</li>
            ))}
          </ul>
          {a.gaps.length > MAX_GAPS_VISIVEIS && (
            <p className="mt-1 text-xs text-zinc-400">
              … e mais {a.gaps.length - MAX_GAPS_VISIVEIS} lacunas.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-emerald-300">✓ Numeração contínua, sem lacunas.</p>
      )}

      {a.duplicadas.length > 0 && (
        <p className="text-sm text-amber-300">
          Numeração repetida nas questões: {a.duplicadas.join(', ')}.
        </p>
      )}
      {a.semNumero > 0 && (
        <p className="text-sm text-amber-300">{a.semNumero} questão(ões) sem número.</p>
      )}
      {a.paginasSemTexto.length > 0 && (
        <p className="text-sm text-amber-300">
          Páginas sem texto selecionável (podem ser imagens): {a.paginasSemTexto.join(', ')}.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {a.comAvisos > 0 && (
          <Link
            to="/avisos"
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
          >
            Resolver {a.comAvisos} aviso(s)
          </Link>
        )}
        <Link
          to="/revisar"
          className="rounded-md border border-zinc-700 px-4 py-2 text-sm text-zinc-100 hover:border-red-500"
        >
          Revisar questões
        </Link>
      </div>
    </section>
  );
}

export default PainelAuditoria;
