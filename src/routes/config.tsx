import { assuntosDaArea } from "../core/catalogo";
import { vincularDicionarios } from "../core/dicionariosCatalogo";
import { useCatalogo } from "../store/useCatalogo";
import { ListaSugestoes } from "../ui/ListaSugestoes";
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { prepararEdicaoLote, valoresPadrao } from "../core/edicaoLote";
import { useStore } from '../store/useStore';
import type { PrioridadeTag } from '../types';
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO, CLASSE_INPUT, CLASSE_ROTULO } from '../ui/Editor';

export const Route = createFileRoute('/config')({
  head: () => ({ meta: [
    { title: 'Configurações — Triagem Caderno' },
    { name: 'description', content: 'Configure os dicionários de áreas, assuntos e os parâmetros de extração.' },
    { property: 'og:title', content: 'Configurações — Triagem Caderno' },
    { property: 'og:description', content: 'Configure os dicionários de áreas, assuntos e os parâmetros de extração.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: PaginaConfig,
});

const ROTULO_PRIORIDADE: Record<PrioridadeTag, string> = {
  especifica: 'Específica (sobrepõe)',
  normal: 'Normal',
};

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div>
        <h2 className="font-serif text-xl italic">{titulo}</h2>
        {descricao && <p className="text-sm text-zinc-400">{descricao}</p>}
      </div>
      {children}
    </section>
  );
}

function PaginaConfig() {
  const config = useStore((s) => s.config);
  const { catalogo, origem, atualizando, falhou, atualizar } = useCatalogo();
  const setConfig = useStore((s) => s.setConfig);
  const restaurar = useStore((s) => s.restaurarConfigPadrao);
  const adicionarArea = useStore((s) => s.adicionarMapeamentoArea);
  const atualizarArea = useStore((s) => s.atualizarMapeamentoArea);
  const removerArea = useStore((s) => s.removerMapeamentoArea);
  const adicionarAssunto = useStore((s) => s.adicionarMapeamentoAssunto);
  const atualizarAssunto = useStore((s) => s.atualizarMapeamentoAssunto);
  const removerAssunto = useStore((s) => s.removerMapeamentoAssunto);
  const reaplicarAreas = useStore((s) => s.reaplicarDicionarioArea);
  const aplicarAssuntoPadrao = useStore((s) => s.aplicarAssuntoPadrao);
  const questoes = useStore((s) => s.questoes);
  const aplicarEdicao = useStore((s) => s.aplicarEdicaoLote);
  const [sobrescrever, setSobrescrever] = useState(false);
  const [resultado, setResultado] = useState("");
  const [resultadoDicionarios, setResultadoDicionarios] = useState("");
  const padroes = valoresPadrao(config);
  const totalAfetado = prepararEdicaoLote(catalogo, questoes, padroes, sobrescrever).size;
  const totalQuestoes = questoes.length;

  const [novaTag, setNovaTag] = useState('');
  const [novaArea, setNovaArea] = useState('');
  const [novaPrioridade, setNovaPrioridade] = useState<PrioridadeTag>('normal');
  const [novaTagAssunto, setNovaTagAssunto] = useState('');
  const [novoAssunto, setNovoAssunto] = useState('');
  const [catalogoTexto, setCatalogoTexto] = useState(config.catalogoAssuntos.join('\n'));
  const [anoTexto, setAnoTexto] = useState<string | null>(null);

  const adicionarMapeamentoArea = () => {
    if (!novaTag.trim() || !novaArea.trim()) return;
    adicionarArea({ tag: novaTag.trim(), area: novaArea.trim(), prioridade: novaPrioridade });
    setNovaTag('');
    setNovaArea('');
  };

  const adicionarMapeamentoAssunto = () => {
    if (!novaTagAssunto.trim() || !novoAssunto.trim()) return;
    adicionarAssunto({ tag: novaTagAssunto.trim(), assunto: novoAssunto.trim() });
    setNovaTagAssunto('');
    setNovoAssunto('');
  };

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 text-zinc-100">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-3xl italic">Configurações</h1>
        <Link to="/" className={CLASSE_BOTAO}>
          ← Início
        </Link>
      </header>

      <Secao titulo="Catálogo oficial do Caderno">
        <p role="status" className="text-sm text-zinc-400">
          {atualizando
            ? "Atualizando catálogo…"
            : origem === "inicial"
              ? "Usando o catálogo inicial incluído no Triagem."
              : origem === "cache" || falhou
                ? "Usando o último catálogo válido."
                : "Catálogo atualizado com o Caderno."}
          {falhou && " Não foi possível consultar o Caderno."}
        </p>
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={atualizando}
          onClick={() => void atualizar()}
        >
          Atualizar catálogo
        </button>
      </Secao>

      <Secao
        titulo="Valores padrão"
        descricao="Use estes valores ao editar o lote. O ano padrão só é aplicado por ação explícita neste lote."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="area-padrao" className={CLASSE_ROTULO}>
              Área padrão
            </label>
            <input
              id="area-padrao"
              list="sugestoes-area-padrao"
              className={CLASSE_INPUT}
              value={config.areaPadrao}
              onChange={(e) => setConfig({ areaPadrao: e.target.value })}
            />
            <ListaSugestoes
              id="sugestoes-area-padrao"
              valores={catalogo.areas.map((item) => item.nome)}
            />
          </div>
          <div>
            <label htmlFor="assunto-padrao" className={CLASSE_ROTULO}>
              Assunto padrão
            </label>
            <input
              id="assunto-padrao"
              list="sugestoes-assunto-padrao"
              className={CLASSE_INPUT}
              value={config.assuntoPadrao}
              onChange={(e) => setConfig({ assuntoPadrao: e.target.value })}
            />
            <ListaSugestoes
              id="sugestoes-assunto-padrao"
              valores={assuntosDaArea(catalogo, config.areaPadrao)?.map((item) => item.nome) ?? []}
            />
          </div>
          <div>
            <label htmlFor="instituicao-padrao" className={CLASSE_ROTULO}>
              Instituição padrão
            </label>
            <input
              id="instituicao-padrao"
              list="sugestoes-instituicao-padrao"
              className={CLASSE_INPUT}
              value={config.instituicaoPadrao}
              onChange={(e) => setConfig({ instituicaoPadrao: e.target.value })}
            />
            <ListaSugestoes
              id="sugestoes-instituicao-padrao"
              valores={catalogo.instituicoes.map((item) => item.nome)}
            />
          </div>
          <div>
            <label htmlFor="ano-padrao" className={CLASSE_ROTULO}>Ano padrão (1990–2026)</label>
            <input
              id="ano-padrao"
              type="number"
              min={1990}
              max={2026}
              inputMode="numeric"
              className={CLASSE_INPUT}
              value={anoTexto ?? config.anoPadrao ?? ""}
              onChange={(e) => {
                setAnoTexto(e.target.value);
                const n = Number(e.target.value);
                setConfig({ anoPadrao: Number.isInteger(n) && n >= 1990 && n <= 2026 ? n : null });
              }}
            />
          </div>
          <div>
            <label htmlFor="alternativas-esperadas" className={CLASSE_ROTULO}>Alternativas esperadas</label>
            <select
              id="alternativas-esperadas"
              className={CLASSE_INPUT}
              value={config.alternativasEsperadas}
              onChange={(e) => setConfig({ alternativasEsperadas: e.target.value === '4' ? 4 : 5 })}
            >
              <option value={4}>4 alternativas (A–D)</option>
              <option value={5}>5 alternativas (A–E)</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sobrescrever}
            onChange={(e) => setSobrescrever(e.target.checked)}
          />
          Sobrescrever campos já preenchidos
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={CLASSE_BOTAO}
            disabled={!totalAfetado}
            onClick={() => {
              aplicarEdicao(padroes, sobrescrever);
              setResultado(`${totalAfetado} questão(ões) atualizada(s).`);
            }}
          >
            Aplicar a este lote ({totalAfetado})
          </button>
          <Link to="/revisar" className={CLASSE_BOTAO}>
            Escolher questões para aplicar
          </Link>
        </div>
        <p role="status" className="text-sm text-zinc-400">
          {resultado}
        </p>
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={totalQuestoes === 0}
          onClick={() => aplicarAssuntoPadrao(undefined, false)}
        >
          Aplicar assunto padrão às questões sem assunto
        </button>
      </Secao>

      <Secao
        titulo="Leitura da numeração"
        descricao="Controla o parser sequencial: cada questão deve ser a seguinte da anterior (ou saltar até o limite, com aviso de lacuna)."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={CLASSE_ROTULO}>Salto máximo entre questões</label>
            <input
              type="number"
              min={1}
              max={10}
              className={CLASSE_INPUT}
              value={config.saltoMaximo}
              onChange={(e) => setConfig({ saltoMaximo: Math.min(10, Math.max(1, parseInt(e.target.value, 10) || 3)) })}
            />
          </div>
          <div>
            <label className={CLASSE_ROTULO}>Número da primeira questão (vazio = detectar)</label>
            <input
              type="number"
              min={1}
              className={CLASSE_INPUT}
              value={config.numeroInicial ?? ''}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                setConfig({ numeroInicial: Number.isFinite(n) && n >= 1 ? n : null });
              }}
            />
          </div>
        </div>
      </Secao>

      <Secao
        titulo="Dicionário de áreas"
        descricao='Tag → área. Tags "específicas" sobrepõem as "normais". Se tags de áreas diferentes empatarem na mesma prioridade, a primeira da lista é aplicada e a questão recebe o aviso "Conflito de área". Use "tag*" para casar por prefixo; acentos e maiúsculas são ignorados.'
      >
        <div className="space-y-2 pb-2">
          <p className="text-sm text-zinc-400">
            Use palavras-chave ligadas ao par oficial de área e assunto do Caderno.
            Regras editadas manualmente e questões já carregadas são preservadas.
          </p>
          <button
            type="button"
            className={CLASSE_BOTAO}
            onClick={() => {
              if (config.seguirCatalogo) {
                setConfig({ seguirCatalogo: false });
                setResultadoDicionarios('Vínculo pausado. As regras atuais foram mantidas.');
                return;
              }
              const regras = vincularDicionarios(config, catalogo);
              setConfig({ ...regras, seguirCatalogo: true });
              const total = regras.dicionarioArea.filter((m) => m.origem === 'catalogo').length;
              setResultadoDicionarios(total + ' palavras-chave vinculadas ao catálogo.');
            }}
          >
            {config.seguirCatalogo ? "Pausar vínculo com o Caderno" : "Preencher e vincular ao Caderno"}
          </button>
          <p role="status" className="text-sm text-zinc-400">{resultadoDicionarios}</p>
        </div>
        <div className="space-y-2">
          {config.dicionarioArea.map((m, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_12rem_auto]">
              <input
                aria-label="Tag"
                className={CLASSE_INPUT}
                value={m.tag}
                onChange={(e) => atualizarArea(i, { tag: e.target.value })}
              />
              <input
                aria-label="Área"
                className={CLASSE_INPUT}
                value={m.area}
                onChange={(e) => atualizarArea(i, { area: e.target.value })}
              />
              <select
                aria-label="Prioridade"
                className={CLASSE_INPUT}
                value={m.prioridade}
                onChange={(e) => atualizarArea(i, { prioridade: e.target.value as PrioridadeTag })}
              >
                {(Object.keys(ROTULO_PRIORIDADE) as PrioridadeTag[]).map((p) => (
                  <option key={p} value={p}>
                    {ROTULO_PRIORIDADE[p]}
                  </option>
                ))}
              </select>
              <button type="button" className={CLASSE_BOTAO} onClick={() => removerArea(i)}>
                Remover
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-2 border-t border-zinc-800 pt-3 sm:grid-cols-[1fr_1fr_12rem_auto]">
          <input
            aria-label="Nova tag"
            placeholder="Nova tag (ex.: apendicite)"
            className={CLASSE_INPUT}
            value={novaTag}
            onChange={(e) => setNovaTag(e.target.value)}
          />
          <input
            aria-label="Nova área"
            placeholder="Área (ex.: Cirurgia Geral)"
            className={CLASSE_INPUT}
            value={novaArea}
            onChange={(e) => setNovaArea(e.target.value)}
          />
          <select
            aria-label="Prioridade da nova tag"
            className={CLASSE_INPUT}
            value={novaPrioridade}
            onChange={(e) => setNovaPrioridade(e.target.value as PrioridadeTag)}
          >
            {(Object.keys(ROTULO_PRIORIDADE) as PrioridadeTag[]).map((p) => (
              <option key={p} value={p}>
                {ROTULO_PRIORIDADE[p]}
              </option>
            ))}
          </select>
          <button type="button" className={CLASSE_BOTAO_PRIMARIO} onClick={adicionarMapeamentoArea}>
            Adicionar
          </button>
        </div>

        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={totalQuestoes === 0}
          onClick={() => {
            if (window.confirm('Reaplicar o dicionário a todas as questões? Áreas editadas manualmente serão recalculadas.')) {
              reaplicarAreas();
            }
          }}
        >
          Reaplicar dicionário às {totalQuestoes} questões carregadas
        </button>
      </Secao>

      <Secao titulo="Dicionário de assuntos" descricao="Tag → assunto. A primeira tag encontrada define o assunto.">
        <div className="space-y-2">
          {config.dicionarioAssunto.map((m, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                aria-label="Tag do assunto"
                className={CLASSE_INPUT}
                value={m.tag}
                onChange={(e) => atualizarAssunto(i, { tag: e.target.value })}
              />
              <input
                aria-label="Assunto"
                className={CLASSE_INPUT}
                value={m.assunto}
                onChange={(e) => atualizarAssunto(i, { assunto: e.target.value })}
              />
              <button type="button" className={CLASSE_BOTAO} onClick={() => removerAssunto(i)}>
                Remover
              </button>
            </div>
          ))}
        </div>
        <div className="grid gap-2 border-t border-zinc-800 pt-3 sm:grid-cols-[1fr_1fr_auto]">
          <input
            aria-label="Nova tag de assunto"
            placeholder="Nova tag"
            className={CLASSE_INPUT}
            value={novaTagAssunto}
            onChange={(e) => setNovaTagAssunto(e.target.value)}
          />
          <input
            aria-label="Novo assunto"
            placeholder="Assunto"
            className={CLASSE_INPUT}
            value={novoAssunto}
            onChange={(e) => setNovoAssunto(e.target.value)}
          />
          <button type="button" className={CLASSE_BOTAO_PRIMARIO} onClick={adicionarMapeamentoAssunto}>
            Adicionar
          </button>
        </div>
      </Secao>

      <Secao
        titulo="Assuntos locais"
        descricao="Um assunto por linha. O editor sugere esta lista para áreas fora do catálogo oficial."
      >
        <textarea
          className={CLASSE_INPUT}
          rows={6}
          value={catalogoTexto}
          onChange={(e) => setCatalogoTexto(e.target.value)}
          onBlur={() =>
            setConfig({
              catalogoAssuntos: [...new Set(catalogoTexto.split('\n').map((l) => l.trim()).filter(Boolean))],
            })
          }
        />
      </Secao>

      <div className="flex justify-end">
        <button
          type="button"
          className={CLASSE_BOTAO}
          onClick={() => {
            if (window.confirm('Restaurar todas as configurações para o padrão?')) {
              restaurar();
              setCatalogoTexto('');
              setAnoTexto('');
            }
          }}
        >
          Restaurar padrões
        </button>
      </div>
    </main>
  );
}
