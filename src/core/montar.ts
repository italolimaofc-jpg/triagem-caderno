import type {
  Aviso,
  Config,
  FonteQuestao,
  MapeamentoArea,
  MapeamentoAssunto,
  Questao,
  QuestaoBruta,
  QuestaoExport,
} from '../types';
import { PREFIXO_CASO, detectarBancaAno, escaparRegex, normalizar } from './regex';
import { recalcularAvisos } from './status';
import { normalizarTagsQuestao } from './tagsQuestao';

export { PREFIXO_CASO };

export function gerarId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/* ───────────── Tags ───────────── */

const cacheTags = new Map<string, RegExp>();

/** Tag sem acento/maiúscula; "tag*" casa por prefixo. */
function regexDaTag(tag: string): RegExp | null {
  const t = normalizar(tag).trim();
  if (!t) return null;
  const guardado = cacheTags.get(t);
  if (guardado) return guardado;
  const prefixo = t.endsWith('*');
  const base = escaparRegex(prefixo ? t.slice(0, -1) : t);
  const re = new RegExp(`(?<![a-z0-9])${base}${prefixo ? '' : '(?![a-z0-9])'}`);
  cacheTags.set(t, re);
  return re;
}

/* ───────────── Área com prioridade e conflito ───────────── */

export interface ResultadoArea {
  area: string;
  /** Preenchido somente quando há conflito (empate entre áreas distintas). */
  candidatas: string[];
  conflito: boolean;
}

/**
 * Regras:
 *  1) tags 'especifica' sobrepõem tags 'normal';
 *  2) se o grupo vencedor tiver áreas distintas → empate: aplica a primeira
 *     (ordem do dicionário) e sinaliza conflito.
 */
export function resolverArea(
  texto: string,
  dicionario: MapeamentoArea[],
  areaPadrao: string,
  enunciado = texto,
): ResultadoArea {
  const alvo = normalizar(texto);
  const foco = normalizar(enunciado);
  const acionadas = dicionario.filter((m) => {
    if (!m.area.trim()) return false;
    const re = regexDaTag(m.tag);
    return re !== null && re.test(m.origem === 'catalogo' ? foco : alvo);
  });
  if (acionadas.length === 0) return { area: areaPadrao, candidatas: [], conflito: false };

  const especificas = acionadas.filter((m) => m.prioridade === 'especifica');
  const vencedoras = especificas.length > 0 ? especificas : acionadas;
  const areas = [...new Set(vencedoras.map((m) => m.area))];

  if (areas.length === 1) return { area: areas[0], candidatas: [], conflito: false };
  return { area: areas[0], candidatas: areas, conflito: true };
}

export function resolverAssunto(
  texto: string,
  dicionario: MapeamentoAssunto[],
  assuntoPadrao: string,
  area?: string,
  enunciado = texto,
): string {
  const alvo = normalizar(texto);
  const foco = normalizar(enunciado);
  for (const m of dicionario) {
    if (m.area && normalizar(m.area).trim() !== normalizar(area ?? '').trim()) continue;
    const re = regexDaTag(m.tag);
    if (re && m.assunto.trim() && re.test(m.origem === 'catalogo' ? foco : alvo)) return m.assunto;
  }
  return assuntoPadrao;
}

function textoParaBusca(q: Pick<Questao, 'enunciado' | 'alternativas' | 'explicacao'>): string {
  return [q.enunciado, ...q.alternativas.map((a) => a.texto), q.explicacao].join(' \n ');
}

/* ───────────── Montagem ───────────── */

export function montarQuestoes(
  brutas: QuestaoBruta[],
  config: Config,
  arquivo?: Omit<FonteQuestao, "numeroOriginal" | "paginas">,
): Questao[] {
  return brutas.map((b) => {
    const { instituicao, ano, textoLimpo } = detectarBancaAno(b.enunciado);
    const enunciado = b.casoCompartilhado
      ? `${PREFIXO_CASO}\n\n${b.casoCompartilhado}\n\n${textoLimpo}`
      : textoLimpo;

    const busca = textoParaBusca({ enunciado, alternativas: b.alternativas, explicacao: b.explicacao });
    const area: ResultadoArea = b.area
      ? { area: b.area, candidatas: [], conflito: false }
      : resolverArea(busca, config.dicionarioArea, config.areaPadrao, enunciado);

    const avisos: Aviso[] = [];
    if (b.gapAntes) avisos.push('GAP_NUMERACAO');
    if (area.conflito) avisos.push('CONFLITO_AREA');

    const q: Questao = {
      id: gerarId(),
      numero: b.numero,
      tipo: b.tipo,
      area: area.area,
      assunto: b.assunto || resolverAssunto(busca, config.dicionarioAssunto, config.assuntoPadrao, area.area, enunciado),
      instituicao: instituicao || config.instituicaoPadrao,
      ano: ano ?? config.anoPadrao,
      dificuldade: '',
      enunciado,
      alternativas: b.alternativas,
      resposta: b.resposta,
      explicacao: b.explicacao,
      ...(b.tags?.length ? { tags: b.tags } : {}),
      avisos,
      areasCandidatas: area.candidatas,
      casoCompartilhado: b.casoCompartilhado !== null,
      anulada: b.anulada || undefined,
      fonte: arquivo && {
        ...arquivo,
        numeroOriginal: b.numero,
        paginas: arquivo.metodo === "texto" ? undefined : b.paginas,
      },
    };
    return recalcularAvisos(q, config.alternativasEsperadas);
  });
}

/** Reaplica o dicionário de áreas (útil após editar prioridades em Configurações). */
export function reclassificarAreas(questoes: Questao[], config: Config): Questao[] {
  return questoes.map((q) => {
    const r = resolverArea(textoParaBusca(q), config.dicionarioArea, config.areaPadrao, q.enunciado);
    const avisos: Aviso[] = q.avisos.filter((a) => a !== 'CONFLITO_AREA');
    if (r.conflito) avisos.push('CONFLITO_AREA');
    return recalcularAvisos({ ...q, area: r.area, areasCandidatas: r.candidatas, avisos }, config.alternativasEsperadas);
  });
}

/** Aplica o assunto padrão (Pacote 3) às questões sem assunto — ou a todas, se `sobrescrever`. */
export function aplicarAssuntoPadraoEm(
  questoes: Questao[],
  config: Config,
  ids?: string[],
  sobrescrever = false,
): Questao[] {
  const alvo = ids ? new Set(ids) : null;
  return questoes.map((q) => {
    if (alvo && !alvo.has(q.id)) return q;
    if (q.assunto.trim() && !sobrescrever) return q;
    const assunto = resolverAssunto(textoParaBusca(q), config.dicionarioAssunto, config.assuntoPadrao, q.area, q.enunciado);
    return assunto ? { ...q, assunto } : q;
  });
}

/** Remove os campos internos antes de exportar o JSON do CadernoMQ. */
export function paraExportacao(q: Questao, imagens: string[] = []): QuestaoExport {
  const tags = normalizarTagsQuestao(q.tags ?? []);
  const base = {
    area: q.area,
    assunto: q.assunto,
    instituicao: q.instituicao,
    ano: q.ano,
    dificuldade: q.dificuldade,
    enunciado: q.enunciado,
    explicacao: q.explicacao,
    ...(tags.length ? { tags } : {}),
    ...(imagens.length && q.tipo !== "discursiva" ? { imagens } : {}),
  };
  const resposta = q.resposta.trim().toUpperCase();
  switch (q.tipo) {
    case 'fechada':
      return { ...base, tipo: "fechada", alternativas: q.alternativas, resposta };
    case 'vf':
      return { ...base, tipo: "vf", alternativas: q.alternativas, resposta };
    case 'certo_errado':
      return {
        ...base,
        tipo: 'certo_errado',
        alternativas: [],
        resposta: resposta === "C" || resposta === "E" ? resposta : "",
      };
    case 'discursiva':
      return {
        ...base,
        tipo: "discursiva",
        alternativas: [],
        resposta: q.resposta,
        resposta_modelo: q.resposta.trim() || undefined,
      };
  }
}
