import type { Auditoria, Aviso, Questao, TipoQuestao } from '../types';

export const ROTULO_AVISO: Record<Aviso, string> = {
  SEM_GABARITO: 'Sem gabarito',
  SEM_ALTERNATIVAS: 'Sem alternativas',
  ALTERNATIVAS_INCOMPLETAS: 'Alternativas incompletas',
  ENUNCIADO_CURTO: 'Enunciado muito curto',
  GAP_NUMERACAO: 'Lacuna na numeração',
  CONFLITO_AREA: 'Conflito de área',
  SEM_AREA: 'Sem área',
};

export const DESCRICAO_AVISO: Record<Aviso, string> = {
  SEM_GABARITO: 'Nenhuma resposta válida foi encontrada para esta questão.',
  SEM_ALTERNATIVAS: 'Não foram detectadas alternativas suficientes para o tipo da questão.',
  ALTERNATIVAS_INCOMPLETAS: 'Há menos de 2 alternativas ou alguma está vazia.',
  ENUNCIADO_CURTO: 'O enunciado tem menos de 15 caracteres; pode ter sido cortado.',
  GAP_NUMERACAO: 'A numeração saltou antes desta questão: pode haver questão não detectada.',
  CONFLITO_AREA: 'Tags de áreas diferentes empataram em prioridade. Escolha a área correta.',
  SEM_AREA: 'Nenhuma área foi definida.',
};

export type Gravidade = 'erro' | 'atencao';

export const GRAVIDADE_AVISO: Record<Aviso, Gravidade> = {
  SEM_GABARITO: 'erro',
  SEM_ALTERNATIVAS: 'erro',
  ALTERNATIVAS_INCOMPLETAS: 'erro',
  ENUNCIADO_CURTO: 'atencao',
  GAP_NUMERACAO: 'atencao',
  CONFLITO_AREA: 'atencao',
  SEM_AREA: 'atencao',
};

/** Avisos que vêm do processamento e só saem por ação do usuário. */
export const AVISOS_PERSISTENTES: Aviso[] = ['CONFLITO_AREA', 'GAP_NUMERACAO'];

const ORDEM: Aviso[] = [
  'CONFLITO_AREA',
  'GAP_NUMERACAO',
  'SEM_ALTERNATIVAS',
  'ALTERNATIVAS_INCOMPLETAS',
  'SEM_GABARITO',
  'ENUNCIADO_CURTO',
  'SEM_AREA',
];

export function respostaValida(q: Pick<Questao, 'tipo' | 'resposta' | 'alternativas'>): boolean {
  const r = q.resposta.trim().toUpperCase();
  switch (q.tipo) {
    case 'fechada':
      return q.alternativas.some((a) => a.letra.toUpperCase() === r);
    case 'certo_errado':
      return r === 'C' || r === 'E';
    case 'vf': {
      if (!/^[VF](-[VF])*$/.test(r)) return false;
      return r.split('-').length === q.alternativas.length;
    }
    case 'discursiva':
      return true;
  }
}

export function calcularAvisos(q: Questao): Aviso[] {
  const set = new Set<Aviso>(q.avisos.filter((a) => AVISOS_PERSISTENTES.includes(a)));
  const alts = q.alternativas;

  if (q.tipo === 'fechada') {
    if (alts.length === 0) set.add('SEM_ALTERNATIVAS');
    else if (alts.length < 2 || alts.some((a) => !a.texto.trim())) set.add('ALTERNATIVAS_INCOMPLETAS');
  }
  if (q.tipo === 'vf' && alts.length < 2) set.add('SEM_ALTERNATIVAS');
  if (q.tipo !== 'discursiva' && !respostaValida(q)) set.add('SEM_GABARITO');
  if (q.enunciado.trim().length < 15) set.add('ENUNCIADO_CURTO');
  if (!q.area.trim()) set.add('SEM_AREA');

  return ORDEM.filter((a) => set.has(a));
}

export function recalcularAvisos(q: Questao): Questao {
  return { ...q, avisos: calcularAvisos(q) };
}

/** Define a área, remove o aviso CONFLITO_AREA e limpa as candidatas. */
export function resolverConflitoArea(q: Questao, area: string): Questao {
  return recalcularAvisos({
    ...q,
    area,
    areasCandidatas: [],
    avisos: q.avisos.filter((a): boolean => a !== "CONFLITO_AREA"),
  });
}

export function statusQuestao(q: Questao): 'ok' | 'atencao' | 'erro' {
  if (q.avisos.some((a) => GRAVIDADE_AVISO[a] === 'erro')) return 'erro';
  return q.avisos.length > 0 ? 'atencao' : 'ok';
}

/* ───────────── Auditoria pós-upload ───────────── */

export function calcularAuditoria(questoes: Questao[], paginasSemTexto: number[] = []): Auditoria {
  const porTipo: Record<TipoQuestao, number> = { fechada: 0, certo_errado: 0, vf: 0, discursiva: 0 };
  const vistos = new Set<number>();
  const duplicadas = new Set<number>();
  let semNumero = 0;

  for (const q of questoes) {
    porTipo[q.tipo] += 1;
    if (q.numero === null) {
      semNumero += 1;
      continue;
    }
    if (vistos.has(q.numero)) duplicadas.add(q.numero);
    vistos.add(q.numero);
  }

  const numeros = [...vistos].sort((a, b) => a - b);
  const primeiro = numeros.length ? numeros[0] : null;
  const ultimo = numeros.length ? numeros[numeros.length - 1] : null;

  const gaps: number[] = [];
  if (primeiro !== null && ultimo !== null) {
    for (let n = primeiro; n <= ultimo; n++) if (!vistos.has(n)) gaps.push(n);
  }

  const gabaritaveis = questoes.filter((q) => q.tipo !== 'discursiva');
  const comGabarito = gabaritaveis.filter((q) => respostaValida(q)).length;
  const taxa = gabaritaveis.length ? Math.round((comGabarito / gabaritaveis.length) * 100) : null;

  let intervalo = 'Nenhuma questão numerada';
  if (primeiro !== null && ultimo !== null) {
    intervalo = primeiro === ultimo ? `Questão ${primeiro}` : `Questões ${primeiro} a ${ultimo}`;
  }

  return {
    total: questoes.length,
    primeiro,
    ultimo,
    intervalo,
    gaps,
    duplicadas: [...duplicadas].sort((a, b) => a - b),
    semNumero,
    comGabarito,
    gabaritaveis: gabaritaveis.length,
    taxaGabarito: taxa,
    textoGabarito: taxa === null ? '—' : `${comGabarito}/${gabaritaveis.length} (${taxa}%)`,
    comAvisos: questoes.filter((q) => q.avisos.length > 0).length,
    porTipo,
    paginasSemTexto,
  };
}
