import { useImagensRecortes } from "../hooks/use-imagens-recortes";
import { assuntosDaArea, resolverRotulos } from "../core/catalogo";
import { useCatalogo } from "../store/useCatalogo";
import { ListaSugestoes } from "./ListaSugestoes";
import { avaliarExportacao, exigeFigura } from "../core/exportacao";
import { lerTagsQuestao } from "../core/tagsQuestao";
import { useEffect, useMemo, useState } from 'react';
import { estaAnulada, ROTULO_AVISO, GRAVIDADE_AVISO } from "../core/status";
import { useStore } from '../store/useStore';
import {
  DIFICULDADES,
  TIPOS_QUESTAO,
  type Alternativa,
  type Aviso,
  type Dificuldade,
  type Questao,
  type TipoQuestao,
} from '../types';

/* ───────────── Estilos compartilhados ───────────── */

export const CLASSE_INPUT =
  'w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none';
export const CLASSE_ROTULO = 'mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-400';
export const CLASSE_BOTAO =
  'rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 transition hover:border-red-500 hover:text-red-400 disabled:opacity-50';
export const CLASSE_BOTAO_PRIMARIO =
  'rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:opacity-50';

/* ───────────── Chip de aviso ───────────── */

export function ChipAviso({ aviso }: { aviso: Aviso }) {
  const erro = GRAVIDADE_AVISO[aviso] === 'erro';
  return (
    <span
      className={
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs ' +
        (erro
          ? 'border-red-500/50 bg-red-500/10 text-red-300'
          : 'border-amber-500/50 bg-amber-500/10 text-amber-300')
      }
    >
      {ROTULO_AVISO[aviso]}
    </span>
  );
}

/* ───────────── Alerta de conflito de área (1 clique) ───────────── */

export function AlertaConflitoArea({ questao }: { questao: Questao }) {
  const resolverConflito = useStore((s) => s.resolverConflito);
  if (!questao.avisos.includes('CONFLITO_AREA')) return null;

  return (
    <div role="alert" className="rounded-lg border border-amber-500/60 bg-amber-500/10 p-3">
      <p className="text-sm font-semibold text-amber-300">⚠ Conflito de área</p>
      <p className="mt-1 text-sm text-zinc-300">
        Tags de áreas diferentes empataram em prioridade. Aplicada provisoriamente:{' '}
        <strong className="text-zinc-100">{questao.area || '—'}</strong>. Escolha a área correta:
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {questao.areasCandidatas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => resolverConflito(questao.id, area)}
            className="rounded-md border border-amber-500/70 bg-amber-500/20 px-3 py-1.5 text-sm font-medium text-amber-100 transition hover:bg-amber-500/40"
          >
            [ Usar {area} ]
          </button>
        ))}
      </div>
    </div>
  );
}

/* ───────────── Campo com confirmação ao sair (evita gravar a cada tecla) ───────────── */

interface CampoProps {
  id?: string;
  valor: string;
  aoConfirmar: (valor: string) => void;
  normalizarValor?: (valor: string) => string;
  multilinha?: boolean;
  linhas?: number;
  lista?: string;
  placeholder?: string;
  tipo?: 'text' | 'number';
}

function Campo({
  id,
  valor,
  aoConfirmar,
  normalizarValor,
  multilinha,
  linhas = 4,
  lista,
  placeholder,
  tipo = "text",
}: CampoProps) {
  const [local, setLocal] = useState(valor);
  useEffect(() => setLocal(valor), [valor]);

  const confirmar = () => {
    if (local === valor) return;
    const normalizado = normalizarValor?.(local) ?? local;
    setLocal(normalizado);
    if (normalizado !== valor) aoConfirmar(normalizado);
  };

  if (multilinha) {
    return (
      <textarea
        className={CLASSE_INPUT}
        rows={linhas}
        value={local}
        placeholder={placeholder}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={confirmar}
      />
    );
  }
  return (
    <input
      className={CLASSE_INPUT}
      id={id}
      type={tipo}
      list={lista}
      value={local}
      placeholder={placeholder}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={confirmar}
    />
  );
}

/* ───────────── Editor ───────────── */

export function Editor({ questao }: { questao: Questao }) {
  const atualizar = useStore((s) => s.atualizarQuestao);
  const alternativasEsperadas = useStore((s) => s.config.alternativasEsperadas);
  const { imagens, carregando } = useImagensRecortes([questao]);
  const avaliacao = avaliarExportacao(questao, alternativasEsperadas, imagens);
  const dicionarioArea = useStore((s) => s.config.dicionarioArea);
  const catalogo = useCatalogo((s) => s.catalogo);
  const catalogoLocal = useStore((s) => s.config.catalogoAssuntos);
  const dicionarioAssunto = useStore((s) => s.config.dicionarioAssunto);

  const areasConhecidas = useMemo(
    () => [
      ...new Set([
        ...catalogo.areas.map((area) => area.nome),
        ...dicionarioArea.map((m) => m.area).filter(Boolean),
      ]),
    ],
    [catalogo, dicionarioArea],
  );
  const assuntosLocais = useMemo(
    () => [
      ...new Set([...catalogoLocal, ...dicionarioAssunto.map((m) => m.assunto)].filter(Boolean)),
    ],
    [catalogoLocal, dicionarioAssunto],
  );
  const assuntosConhecidos =
    assuntosDaArea(catalogo, questao.area)?.map((item) => item.nome) ?? assuntosLocais;
  const idAreas = `areas-${questao.id}`;
  const idAssuntos = `assuntos-${questao.id}`;
  const idInstituicoes = `instituicoes-${questao.id}`;
  const patch = (p: Partial<Questao>) => atualizar(questao.id, p);
  const normalizarRotulo = (campo: "area" | "assunto" | "instituicao", valor: string) => {
    const resolvido = resolverRotulos(catalogo, {
      area: questao.area,
      assunto: questao.assunto,
      instituicao: questao.instituicao,
      [campo]: valor,
    });
    return resolvido[campo];
  };

  const mudarTipo = (tipo: TipoQuestao) => {
    const semAlternativas = tipo === 'certo_errado' || tipo === 'discursiva';
    patch({ tipo, resposta: '', alternativas: semAlternativas ? [] : questao.alternativas });
  };

  const mudarAlternativa = (i: number, parcial: Partial<Alternativa>) =>
    patch({ alternativas: questao.alternativas.map((a, j) => (j === i ? { ...a, ...parcial } : a)) });

  const adicionarAlternativa = () => {
    const letra = String.fromCharCode(65 + questao.alternativas.length);
    patch({ alternativas: [...questao.alternativas, { letra, texto: '' }] });
  };

  const removerAlternativa = (i: number) => {
    const restantes = questao.alternativas
      .filter((_, j) => j !== i)
      .map((a, j) => ({ ...a, letra: String.fromCharCode(65 + j) }));
    patch({ alternativas: restantes, resposta: '' });
  };

  const [rascunhoVf, setRascunhoVf] = useState<{
    id: string;
    tipo: TipoQuestao;
    total: number;
    resposta: string;
    marcas: string[];
  } | null>(null);
  const marcasVf =
    rascunhoVf?.id === questao.id &&
    rascunhoVf.tipo === questao.tipo &&
    rascunhoVf.total === questao.alternativas.length &&
    rascunhoVf.resposta === questao.resposta
      ? rascunhoVf.marcas
      : questao.resposta.split('-');
  const mudarMarcaVf = (i: number, marca: string) => {
    const marcas = questao.alternativas.map((_, j) => (j === i ? marca : (marcasVf[j] ?? '')));
    const resposta = marcas.every((m) => m === 'V' || m === 'F') ? marcas.join('-') : '';
    setRascunhoVf({ id: questao.id, tipo: questao.tipo, total: marcas.length, resposta, marcas });
    patch({ resposta });
  };

  return (
    <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-serif text-xl italic text-zinc-100">
          Questão {questao.numero ?? 's/n'}
          {questao.casoCompartilhado && (
            <span className="ml-2 align-middle text-xs not-italic text-zinc-400">(caso compartilhado)</span>
          )}
        </h3>
        <div className="flex flex-wrap gap-1">
          {questao.avisos.map((a) => (
            <ChipAviso key={a} aviso={a} />
          ))}
        </div>
      </header>

      {!carregando && avaliacao.motivos.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-400">
          {avaliacao.motivos.map((motivo) => (
            <li key={motivo}>{motivo}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={estaAnulada(questao)}
            onChange={(e) => patch({ anulada: e.target.checked })}
          />
          Questão anulada
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={exigeFigura(questao)}
            onChange={(e) => patch({ figuraIndispensavel: e.target.checked })}
          />
          Figura indispensável
        </label>
      </div>

      <AlertaConflitoArea questao={questao} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className={CLASSE_ROTULO}>Tipo</label>
          <select
            className={CLASSE_INPUT}
            value={questao.tipo}
            onChange={(e) => mudarTipo(e.target.value as TipoQuestao)}
          >
            {TIPOS_QUESTAO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`campo-${idAreas}`} className={CLASSE_ROTULO}>
            Área
          </label>
          <Campo
            id={`campo-${idAreas}`}
            valor={questao.area}
            lista={idAreas}
            normalizarValor={(v) => normalizarRotulo("area", v)}
            aoConfirmar={(v) => patch({ area: v })}
          />
          <ListaSugestoes id={idAreas} valores={areasConhecidas} />
        </div>
        <div>
          <label htmlFor={`campo-${idAssuntos}`} className={CLASSE_ROTULO}>
            Assunto
          </label>
          <Campo
            id={`campo-${idAssuntos}`}
            valor={questao.assunto}
            lista={idAssuntos}
            normalizarValor={(v) => normalizarRotulo("assunto", v)}
            aoConfirmar={(v) => patch({ assunto: v })}
          />
          <ListaSugestoes id={idAssuntos} valores={assuntosConhecidos} />
        </div>
        <div>
          <label htmlFor={`campo-${idInstituicoes}`} className={CLASSE_ROTULO}>
            Instituição
          </label>
          <Campo
            id={`campo-${idInstituicoes}`}
            valor={questao.instituicao}
            lista={idInstituicoes}
            normalizarValor={(v) => normalizarRotulo("instituicao", v)}
            aoConfirmar={(v) => patch({ instituicao: v })}
          />
          <ListaSugestoes
            id={idInstituicoes}
            valores={catalogo.instituicoes.map((item) => item.nome)}
          />
        </div>
        <div>
          <label className={CLASSE_ROTULO}>Ano</label>
          <Campo
            tipo="number"
            valor={questao.ano === null ? '' : String(questao.ano)}
            aoConfirmar={(v) => {
              const n = parseInt(v, 10);
              patch({ ano: Number.isFinite(n) && n >= 1990 && n <= 2026 ? n : null });
            }}
          />
        </div>
        <div>
          <label className={CLASSE_ROTULO}>Dificuldade</label>
          <select
            className={CLASSE_INPUT}
            value={questao.dificuldade}
            onChange={(e) => patch({ dificuldade: e.target.value as Dificuldade })}
          >
            {DIFICULDADES.map((d) => (
              <option key={d.valor} value={d.valor}>
                {d.rotulo}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={CLASSE_ROTULO}>Enunciado</label>
        <Campo multilinha linhas={6} valor={questao.enunciado} aoConfirmar={(v) => patch({ enunciado: v })} />
      </div>

      {(questao.tipo === 'fechada' || questao.tipo === 'vf') && (
        <div className="space-y-2">
          <label className={CLASSE_ROTULO}>
            {questao.tipo === 'vf' ? 'Itens (Verdadeiro/Falso)' : 'Alternativas'}
          </label>
          {questao.alternativas.map((alt, i) => (
            <div key={`${alt.letra}-${i}`} className="flex items-start gap-2">
              <span className="mt-2 w-6 text-center text-sm font-semibold text-red-400">{alt.letra}</span>
              <div className="flex-1">
                <Campo
                  multilinha
                  linhas={2}
                  valor={alt.texto}
                  aoConfirmar={(v) => mudarAlternativa(i, { texto: v })}
                />
              </div>
              {questao.tipo === 'vf' && (
                <select
                  aria-label={`Resposta do item ${alt.letra}`}
                  className={CLASSE_INPUT + ' !w-24'}
                  value={marcasVf[i] ?? ''}
                  onChange={(e) => mudarMarcaVf(i, e.target.value)}
                >
                  <option value="">—</option>
                  <option value="V">V</option>
                  <option value="F">F</option>
                </select>
              )}
              <button type="button" className={CLASSE_BOTAO} onClick={() => removerAlternativa(i)}>
                Remover
              </button>
            </div>
          ))}
          <button type="button" className={CLASSE_BOTAO} onClick={adicionarAlternativa}>
            + Adicionar {questao.tipo === 'vf' ? 'item' : 'alternativa'}
          </button>
        </div>
      )}

      <div>
        <label className={CLASSE_ROTULO}>
          {questao.tipo === 'discursiva' ? 'Resposta esperada (opcional)' : 'Gabarito'}
        </label>
        {questao.tipo === 'fechada' && (
          <select
            className={CLASSE_INPUT + ' sm:!w-48'}
            value={questao.resposta}
            onChange={(e) => patch({ resposta: e.target.value })}
          >
            <option value="">Sem gabarito</option>
            {questao.alternativas.map((a) => (
              <option key={a.letra} value={a.letra}>
                {a.letra}
              </option>
            ))}
          </select>
        )}
        {questao.tipo === 'certo_errado' && (
          <select
            className={CLASSE_INPUT + ' sm:!w-48'}
            value={questao.resposta}
            onChange={(e) => patch({ resposta: e.target.value })}
          >
            <option value="">Sem gabarito</option>
            <option value="C">Certo</option>
            <option value="E">Errado</option>
          </select>
        )}
        {questao.tipo === 'vf' && (
          <p className="text-sm text-zinc-400">
            Sequência: <strong className="text-zinc-100">{questao.resposta || 'incompleta'}</strong>
          </p>
        )}
        {questao.tipo === 'discursiva' && (
          <Campo multilinha linhas={3} valor={questao.resposta} aoConfirmar={(v) => patch({ resposta: v })} />
        )}
      </div>

      {questao.origemGabarito && (
        <p className="break-words text-xs text-zinc-400">
          Gabarito: {questao.origemGabarito.arquivo} · versão {questao.origemGabarito.versao}
          {questao.origemGabarito.pagina
            ? ` · página ${questao.origemGabarito.pagina}`
            : ` · linha ${questao.origemGabarito.linha}`}
        </p>
      )}

      <div>
        <label htmlFor={`tags-${questao.id}`} className={CLASSE_ROTULO}>Tags da questão</label>
        <Campo id={`tags-${questao.id}`} valor={(questao.tags ?? []).join('; ')}
          placeholder="Crise asmática grave; Corticoide sistêmico"
          normalizarValor={(valor) => lerTagsQuestao(valor).join('; ')}
          aoConfirmar={(valor) => patch({ tags: lerTagsQuestao(valor) })} />
        <p className="mt-1 text-xs text-zinc-400">Separe por ponto e vírgula. Até 10 tags, com até 40 caracteres cada.</p>
      </div>

      <div>
        <label className={CLASSE_ROTULO}>Explicação / comentário</label>
        <Campo multilinha linhas={4} valor={questao.explicacao} aoConfirmar={(v) => patch({ explicacao: v })} />
      </div>
    </div>
  );
}

export default Editor;
