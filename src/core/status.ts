import type { Auditoria, Aviso, Questao, TipoQuestao } from '../types';
import { PREFIXO_CASO, RE_ANULADA, RE_REF_IMAGEM } from "./regex";

export const ROTULO_AVISO: Record<Aviso, string> = {
  SEM_GABARITO: 'Sem gabarito',
  SEM_ALTERNATIVAS: 'Sem alternativas',
  ALTERNATIVAS_INCOMPLETAS: 'Alternativas incompletas',
  ENUNCIADO_CURTO: 'Enunciado muito curto',
  GAP_NUMERACAO: 'Lacuna na numeração',
  CONFLITO_AREA: 'Conflito de área',
  SEM_AREA: 'Sem área',
  REF_IMAGEM: 'Cita imagem',
  TRECHO_ILEGIVEL: "Trecho ilegível",
};

export const DESCRICAO_AVISO: Record<Aviso, string> = {
  SEM_GABARITO: 'Nenhuma resposta válida foi encontrada para esta questão.',
  SEM_ALTERNATIVAS: 'Não foram detectadas alternativas suficientes para o tipo da questão.',
  ALTERNATIVAS_INCOMPLETAS: 'Há menos alternativas do que o esperado (veja Configurações) ou alguma está vazia.',
  ENUNCIADO_CURTO: 'O enunciado tem menos de 15 caracteres; pode ter sido cortado.',
  GAP_NUMERACAO: 'A numeração saltou antes desta questão: pode haver questão não detectada.',
  CONFLITO_AREA: 'Tags de áreas diferentes empataram em prioridade. Escolha a área correta.',
  SEM_AREA: 'Nenhuma área foi definida.',
  REF_IMAGEM: 'O enunciado faz referência a imagem, figura ou exame visual.',
  TRECHO_ILEGIVEL: "Confira o trecho marcado como ilegível na fonte.",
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
  REF_IMAGEM: 'atencao',
  TRECHO_ILEGIVEL: "erro",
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
  'REF_IMAGEM',
  "TRECHO_ILEGIVEL",
];

export function estaAnulada(q: Questao): boolean {
  return q.anulada ?? (RE_ANULADA.test(q.resposta) || RE_ANULADA.test(q.enunciado));
}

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

/** Não replica um aviso de imagem presente apenas no caso compartilhado. */
export function textoProprioDaQuestao(enunciado: string): string {
  const texto = enunciado.trimStart();
  if (!texto.startsWith(PREFIXO_CASO)) return enunciado;
  const partes = texto.slice(PREFIXO_CASO.length).split('\n\n').filter((p) => p.trim().length > 0);
  return partes.length >= 2 ? partes.slice(1).join('\n\n') : '';
}

export function calcularAvisos(q: Questao, alternativasEsperadas = 5): Aviso[] {
  const set = new Set<Aviso>(q.avisos.filter((a) => AVISOS_PERSISTENTES.includes(a)));
  const alts = q.alternativas;

  if (q.tipo === 'fechada') {
    if (alts.length === 0) set.add('SEM_ALTERNATIVAS');
    else if (alts.length < 2 || alts.length < alternativasEsperadas || alts.some((a) => !a.texto.trim())) set.add('ALTERNATIVAS_INCOMPLETAS');
  }
  if (q.tipo === 'vf' && alts.length < 2) set.add('SEM_ALTERNATIVAS');
  if (q.tipo !== "discursiva" && !estaAnulada(q) && !respostaValida(q)) set.add("SEM_GABARITO");
  if (q.enunciado.trim().length < 15) set.add('ENUNCIADO_CURTO');
  if (!q.area.trim()) set.add('SEM_AREA');
  if (RE_REF_IMAGEM.test(textoProprioDaQuestao(q.enunciado))) set.add('REF_IMAGEM');
  if (
    [q.enunciado, q.explicacao, ...alts.map((a) => a.texto)].some((texto) =>
      /\[ileg[ií]vel\]/i.test(texto),
    )
  )
    set.add("TRECHO_ILEGIVEL");

  return ORDEM.filter((a) => set.has(a));
}

export function recalcularAvisos(q: Questao, alternativasEsperadas = 5): Questao {
  return { ...q, avisos: calcularAvisos(q, alternativasEsperadas) };
}

/** Define a área, remove o aviso CONFLITO_AREA e limpa as candidatas. */
export function resolverConflitoArea(q: Questao, area: string, alternativasEsperadas = 5): Questao {
  return recalcularAvisos({
    ...q,
    area,
    areasCandidatas: [],
    avisos: q.avisos.filter((a): boolean => a !== "CONFLITO_AREA"),
  }, alternativasEsperadas);
}

export function statusQuestao(q: Questao): 'ok' | 'atencao' | 'erro' {
  if (q.avisos.some((a) => GRAVIDADE_AVISO[a] === 'erro')) return 'erro';
  return q.avisos.length > 0 ? 'atencao' : 'ok';
}

/* ───────────── Auditoria pós-upload ───────────── */

export function calcularAuditoria(questoes: Questao[], paginasSemTexto: number[] = []): Auditoria {
  const porTipo: Record<TipoQuestao, number> = { fechada: 0, certo_errado: 0, vf: 0, discursiva: 0 };
  const porLote = new Map<string | undefined, Set<number>>();
  const duplicadas = new Set<number>();
  let semNumero = 0;

  for (const q of questoes) {
    porTipo[q.tipo] += 1;
    if (q.numero === null) {
      semNumero += 1;
      continue;
    }
    const lote = q.fonte?.loteId;
    const vistos = porLote.get(lote) ?? new Set<number>();
    if (vistos.has(q.numero)) duplicadas.add(q.numero);
    vistos.add(q.numero);
    porLote.set(lote, vistos);
  }

  const numeros = [...porLote.values()].flatMap((lote) => [...lote]).sort((a, b) => a - b);
  const primeiro = numeros.length ? numeros[0] : null;
  const ultimo = numeros.length ? numeros[numeros.length - 1] : null;

  const lacunas = new Set<number>();
  for (const vistos of porLote.values()) {
    const ordenados = [...vistos].sort((a, b) => a - b);
    for (let i = 1; i < ordenados.length; i++) {
      for (let n = ordenados[i - 1] + 1; n < ordenados[i]; n++) lacunas.add(n);
    }
  }

  const gabaritaveis = questoes.filter((q) => q.tipo !== "discursiva" && !estaAnulada(q));
  const comGabarito = gabaritaveis.filter((q) => respostaValida(q)).length;
  const taxa = gabaritaveis.length ? Math.round((comGabarito / gabaritaveis.length) * 100) : null;

  let intervalo = 'Nenhuma questão numerada';
  if (primeiro !== null && ultimo !== null) {
    intervalo = primeiro === ultimo ? `Questão ${primeiro}` : `Questões ${primeiro} a ${ultimo}`;
  }

  if (porLote.size > 1) intervalo = `${porLote.size} lotes com numeração própria`;

  return {
    total: questoes.length,
    primeiro,
    ultimo,
    intervalo,
    gaps: [...lacunas].sort((a, b) => a - b),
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
