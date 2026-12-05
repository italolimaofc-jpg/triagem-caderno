/* Expressões regulares e utilitários de texto. 100% determinístico. */

export const normalizar = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const escaparRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const PREFIXO_CASO = '[CASO CLÍNICO COMPARTILHADO]';

/* ───────────── Início de questão ─────────────
 * Aceita: "Questão 01", "QUESTÃO 1:", "Q. 1", "Item 01",
 *         "01.", "1.", "01)", "1 -", "(01)", "[01]"
 */
const RE_INI_PALAVRA =
  /^\s*(?:quest[ãa]o|item|q)\s*\.?\s*(?:n[º°o.]?\s*)?(\d{1,3})(?!\d)\s*[:.)\-–—]?\s*(.*)$/i;
const RE_INI_DELIMITADO = /^\s*[(\[]\s*(\d{1,3})\s*[)\]]\s*(.*)$/;
const RE_INI_NUMERO = /^\s*(\d{1,3})\s*(?:[.)](?=\s|$)|[-–—](?=\s))\s*(.*)$/;

export interface InicioQuestao {
  numero: number;
  resto: string;
  /** true quando há palavra-chave ("Questão", "Q.", "Item") ou delimitadores ((01), [01]). */
  forte: boolean;
}

export function detectarInicioQuestao(texto: string): InicioQuestao | null {
  let m = RE_INI_PALAVRA.exec(texto);
  if (m) return montarInicio(m, true);
  m = RE_INI_DELIMITADO.exec(texto);
  if (m) return montarInicio(m, true);
  m = RE_INI_NUMERO.exec(texto);
  if (m) return montarInicio(m, false);
  return null;
}

function montarInicio(m: RegExpExecArray, forte: boolean): InicioQuestao | null {
  const numero = parseInt(m[1], 10);
  if (!Number.isFinite(numero) || numero < 1) return null;
  return { numero, resto: (m[2] ?? '').trim(), forte };
}

/** "1 mg", "2 dias", "3 %" etc. NÃO iniciam questão. */
export const RE_UNIDADE_APOS_NUMERO =
  /^(?:mg|g|kg|ml|mcg|µg|ug|ui|meq|mmhg|mm|cm|%|dias?|semanas?|mes(?:es)?|m[êe]s|anos?|horas?|h|min|vezes|x)(?![A-Za-zÀ-ÿ])/i;

/* ───────────── Caso clínico compartilhado ───────────── */

const FRAG_QUESTOES = '(?:as?|às?)\\s+quest[õo]es?';
const FRAG_FAIXA = '\\s+(\\d{1,3})\\s*(?:a|à|e|ao|até|-|–|—)\\s*(\\d{1,3})';

const FONTE_CASO =
  '(?:' +
  `para\\s+responder\\s+${FRAG_QUESTOES}` +
  '|' +
  `considere\\s+o\\s+caso.*?para\\s+(?:responder\\s+)?${FRAG_QUESTOES}` +
  '|' +
  `responda\\s+${FRAG_QUESTOES}` +
  ')' +
  FRAG_FAIXA;

export const RE_CASO_COMPARTILHADO = new RegExp(FONTE_CASO, 'i');
export const criarReCasoGlobal = (): RegExp => new RegExp(FONTE_CASO, 'gi');

/* ───────────── Alternativas, VF, gabarito, explicação ───────────── */

export const LETRAS = ['A', 'B', 'C', 'D', 'E'] as const;

/** Grupos: 1 ou 2 = letra; 3 = texto. */
export const RE_ALTERNATIVA =
  /^\s*(?:\(\s*([A-Ea-e])\s*\)|([A-Ea-e])\s*(?:\)|\.(?=\s)|[-–—](?=\s)))\s*(.*)$/;

/** "( ) texto", "( V ) texto", "(F) texto". Grupos: 1 = marca, 2 = texto. */
export const RE_ITEM_VF = /^\s*\(\s*([VFvf]?)\s*\)\s*(\S.*)$/;

export const RE_GABARITO_INLINE =
  /^\s*(?:gabarito\s*(?:oficial)?\s*[:=\-–—]?\s*|(?:resposta(?:\s+correta)?|resp\.?|alternativa\s+correta)\s*[:=\-–—]\s*)(\S.*)$/i;

export const RE_EXPLICACAO =
  /^\s*(?:coment[áa]rios?|explica[çc][ãa]o|justificativa|resolu[çc][ãa]o)\s*(?:da\s+quest[ãa]o)?\s*[:\-–—]?\s*(.*)$/i;

export const RE_CABECALHO_GABARITO = /^\s*(?:gabaritos?|respostas?|chave\s+de\s+corre[çc][ãa]o)\b/i;

export const RE_ANULADA = /^\s*(?:\[\s*)?(?:quest[ãa]o\s+)?anulad[ao](?:\s*\])?[.!]?\s*$/i;

const FONTE_PAR =
  "(?<!\\d)(\\d{1,3})\\s*[-–—:.)=]?\\s*([A-Ea-e]|certo|errado|anulad[ao])(?![A-Za-z0-9])";
export const criarRePar = (): RegExp => new RegExp(FONTE_PAR, 'gi');

export function extrairPares(texto: string): Array<[number, string]> {
  const out: Array<[number, string]> = [];
  for (const m of texto.matchAll(criarRePar())) {
    const n = parseInt(m[1], 10);
    const bruto = m[2].toUpperCase();
    const letra = bruto === 'CERTO' ? 'C' : bruto === 'ERRADO' ? 'E' : bruto;
    if (n >= 1) out.push([n, letra]);
  }
  return out;
}

/** Linha composta quase só por pares "1-A 2-B ...". */
export function ehLinhaDePares(texto: string): boolean {
  const pares = extrairPares(texto);
  if (pares.length < 2) return false;
  const sobra = texto.replace(criarRePar(), '').replace(/[\s,;.|\-–—:]/g, '');
  return sobra.length <= 2;
}

export const RE_JULGUE = /\bjulgue\b|assinale\s+(?:certo|errado)|\(\s*\)\s*certo\s*\(\s*\)\s*errado/i;

/** Itens de lista dentro do enunciado (I, II, 1., -, •). */
export const RE_ITEM_LISTA = /^(?:[-•*●▪]\s|(?:[IVX]{1,4}|\d{1,2})\s*[-–.)]\s|\(\s*[VFvf]?\s*\)\s)/;

/** Referências explícitas a imagens, sem estado entre chamadas. */
export const RE_REF_IMAGEM = /\b(figura|imagem|foto|radiografia|ecg|eletrocardiograma|tomografia|ultrassonografia|resson[âa]ncia|radiologia|esquema)\s+(abaixo|a\s+seguir|acima|ao\s+lado|anexa?)|\[imagem\]|!\[.*?\]\(.*?\)/i;

/* ───────────── Banca e ano ───────────── */

const FONTE_BANCA =
  'USP(?:[-\\s]?(?:SP|RP))?|UNICAMP|UNIFESP|UNESP|UERJ|UFRJ|UFPE|UFMG|UFPR|UFSC|UFRGS|UFBA|UFC|UNB|UFPA|UFAM|' +
  'SUS[-\\s]?SP|SES[-\\s]?[A-Z]{2}|AMRIGS|ENARE|REVALIDA|INEP|ENAMED|PUC(?:[-\\s]?[A-Z]{2})?|FUVEST|CESPE|' +
  'CEBRASPE|FCC|FGV|VUNESP|IDECAN|IBFC|CONSULPLAN|QUADRIX|AOCP|FUNDEP|FAPEC|' +
  'SANTA\\s+CASA(?:[-\\s]?[A-Z]{2})?|HC[-\\s]?FMUSP|EINSTEIN|S[ÍI]RIO[-\\s]?LIB[ÁA]NES|UNIFENAS|FMABC|IAMSPE|PSU[-\\s]?MG';

export const RE_BANCA = new RegExp(`(?<![\\wÀ-ÿ])(?:${FONTE_BANCA})(?![\\wÀ-ÿ])`, 'i');
/** Anos válidos: 1990–2026. */
export const RE_ANO = /(?<!\d)(199\d|20[01]\d|202[0-6])(?!\d)/;

const RE_ROTULO_INICIAL = /^[(\[]\s*([^()\[\]\n]{2,80}?)\s*[)\]]\s*[-–—:]?\s*/;
const RE_BANCA_SEM_PARENTESES = new RegExp(
  `^\\s*((?:${FONTE_BANCA}))(?![\\wÀ-ÿ])[\\s\\-–—/]*(199\\d|20[01]\\d|202[0-6])?\\s*[-–—:.]\\s+`,
  'i',
);

const limparBordas = (s: string) => s.replace(/^[\s\-–—,/;:]+|[\s\-–—,/;:]+$/g, '').trim();

export function detectarBancaAno(enunciado: string): {
  instituicao: string;
  ano: number | null;
  textoLimpo: string;
} {
  const texto = enunciado.trim();
  const rot = RE_ROTULO_INICIAL.exec(texto);
  if (rot) {
    const dentro = rot[1];
    const mAno = RE_ANO.exec(dentro);
    const mBanca = RE_BANCA.exec(dentro);
    if (mAno || mBanca) {
      const instituicao = limparBordas(dentro.replace(RE_ANO, ''));
      if (instituicao.length <= 60) {
        return {
          instituicao: mBanca ? instituicao.toUpperCase() : instituicao,
          ano: mAno ? parseInt(mAno[1], 10) : null,
          textoLimpo: texto.slice(rot[0].length).trim(),
        };
      }
    }
  }
  const sem = RE_BANCA_SEM_PARENTESES.exec(texto.slice(0, 120));
  if (sem) {
    return {
      instituicao: sem[1].toUpperCase().replace(/\s+/g, ' '),
      ano: sem[2] ? parseInt(sem[2], 10) : null,
      textoLimpo: texto.slice(sem[0].length).trim(),
    };
  }
  return { instituicao: '', ano: null, textoLimpo: texto };
}

/* ───────────── Markdown → texto ───────────── */

export function limparLinhaMarkdown(bruta: string): string {
  let t = bruta
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\\([.)\-\[\]()#*_>])/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/, '')
    .replace(/^\s*>\s?/, '');
  const semMarcador = t.replace(/^\s*[-*+]\s+/, '');
  if (semMarcador !== t && /^(?:\(?[A-Ea-e]\s*[).]|\(\s*[VFvf]?\s*\)|\d{1,3}\s*[.)])/.test(semMarcador)) {
    t = semMarcador;
  }
  return t.replace(/\s+$/g, '');
}

/** Junta linhas de PDF em parágrafos, preservando listas e refazendo hifenização. */
export function reflow(linhas: string[]): string {
  let out = '';
  for (const bruta of linhas) {
    const l = bruta.trim();
    if (!l) continue;
    if (!out) {
      out = l;
    } else if (/[A-Za-zÀ-ÿ]-$/.test(out) && /^[a-zà-ÿ]/.test(l)) {
      out = out.slice(0, -1) + l;
    } else if (RE_ITEM_LISTA.test(l) || /:$/.test(out)) {
      out += '\n' + l;
    } else {
      out += ' ' + l;
    }
  }
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}
