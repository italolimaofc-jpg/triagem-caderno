import type { Alternativa, IntervaloPaginas, Linha, QuestaoBruta, TipoQuestao } from "../../types";
import { MARCADOR_DIVISOR } from '../divisores';
import { lerTagsQuestao, normalizarTagsQuestao } from '../tagsQuestao';
import {
  LETRAS,
  RE_ALTERNATIVA,
  RE_ANULADA,
  RE_CABECALHO_GABARITO,
  RE_CASO_COMPARTILHADO,
  RE_EXPLICACAO,
  RE_GABARITO_INLINE,
  RE_ITEM_VF,
  RE_JULGUE,
  RE_REF_IMAGEM,
  RE_UNIDADE_APOS_NUMERO,
  criarReCasoGlobal,
  detectarInicioQuestao,
  ehLinhaDePares,
  extrairPares,
  normalizar,
  reflow,
} from '../regex';

export interface OpcoesParse {
  /** Maior salto aceito entre questões consecutivas (padrão 3). */
  saltoMaximo?: number;
  /** Força o número da primeira questão (padrão: detectar). */
  numeroInicial?: number | null;
  /** Reconhece número inicial ausente quando as primeiras páginas estão ilegíveis. */
  aceitarPrimeiroNumero?: boolean;
  /** Evita que listas numeradas dentro do enunciado virem questões. */
  protegerListas?: boolean;
  /** Reconhece Área:, Assunto: e Tags: na importação direta de Markdown. */
  reconhecerMetadadosMarkdown?: boolean;
}

export interface CasoCompartilhado {
  paginaInicio: number;
  paginaFigura?: number;
  de: number;
  ate: number;
  texto: string;
}

export interface ResultadoParse {
  questoes: QuestaoBruta[];
  /** Números ausentes dentro do intervalo detectado. */
  gaps: number[];
  casos: CasoCompartilhado[];
  gabaritoGlobal: Record<number, string>;
}

interface Bloco {
  numero: number;
  linhas: string[];
  markdown?: Map<number, string>;
  gapAntes: boolean;
  paginas: IntervaloPaginas;
  area?: string;
  assunto?: string;
  tags?: string[];
}

interface CasoPendente {
  paginaInicio: number;
  paginaFigura?: number;
  de: number;
  ate: number;
  linhas: string[];
}

/* ───────────── Análise do corpo de uma questão ───────────── */

interface ItemVf {
  marca: string;
  texto: string;
}

interface Analise {
  enunciado: string[];
  alternativas: Alternativa[];
  itensVf: ItemVf[];
  resposta: string;
  explicacao: string[];
  preservarExplicacao: boolean;
  anulada: boolean;
}

const RE_ALTERNATIVA_SEM_PONTUACAO = /^([A-E])[^\S\n]+(\S.*)$/u;

function notaDeComentarioDoSite(texto: string): boolean {
  // Some embedded fonts split ordinary words and numeric source IDs into fragments.
  return /^essaquestaopossuicomentariodoprofessornosite\d*\.?$/.test(
    normalizar(texto).replace(/\s/g, ''),
  );
}

/**
 * Accept the loose “A text” layout only when a block contains at least A/B/C
 * in order. A leading article “A” alone is ordinary prose, not an option.
 * Keep numbered or individually marked layouts on the existing parser.
 */
function alternativasSemPontuacao(linhas: string[]): Map<number, Alternativa> {
  if (linhas.some((linha) => RE_ALTERNATIVA.test(linha))) return new Map();
  let melhor = new Map<number, Alternativa>();
  let atual = new Map<number, Alternativa>();
  let anterior = -1;

  for (const [i, linha] of linhas.entries()) {
    if (!linha) continue;
    if (RE_GABARITO_INLINE.test(linha) || RE_EXPLICACAO.test(linha)) break;
    if (notaDeComentarioDoSite(linha)) continue;
    if (anterior >= 0 && i - anterior > 14) {
      atual = new Map();
      anterior = -1;
    }
    const candidato = RE_ALTERNATIVA_SEM_PONTUACAO.exec(linha);
    if (!candidato) continue;
    const [, letra, texto] = candidato;
    if (letra === 'A') atual = new Map();
    if (letra !== LETRAS[atual.size]) continue;
    atual.set(i, { letra, texto: texto.trim() });
    anterior = i;
    if (atual.size > melhor.size) melhor = atual;
  }

  return melhor.size >= 3 ? melhor : new Map();
}

const RE_COMENTARIO_MD =
  /^\s*(?:\*\*|__)?(?:coment[áa]rios?|explica[çc][ãa]o|justificativa|resolu[çc][ãa]o)(?:\s+da\s+quest[ãa]o)?(?:\*\*|__)?\s*:(?:\*\*|__)?(?=\s|$)\s*/i;

function analisarLinhas(linhas: string[], markdown?: Map<number, string>): Analise {
  const enunciado: string[] = [];
  const alternativas: Alternativa[] = [];
  const itensVf: ItemVf[] = [];
  const explicacao: string[] = [];
  let resposta = '';
  let preservarExplicacao = false;
  let comentarioEstruturado = false;
  let anulada = false;
  let estado: 'enun' | 'alt' | 'expl' = 'enun';
  let alvo: 'alt' | 'vf' | null = null;
  let bloquearTextoSolto = false;

  const marcadoresSoltos = alternativasSemPontuacao(linhas);
  for (const [indice, texto] of linhas.entries()) {
    const original = markdown?.get(indice);
    if (!texto) {
      if (estado === 'expl' && preservarExplicacao && original !== undefined) explicacao.push(original);
      continue;
    }
    if (marcadoresSoltos.size && notaDeComentarioDoSite(texto)) {
      if (alternativas.length >= 3) {
        alvo = null;
        bloquearTextoSolto = true;
      }
      continue;
    }
    if (texto === MARCADOR_DIVISOR) {
      alvo = null;
      bloquearTextoSolto =
        bloquearTextoSolto || estado === 'expl' || alternativas.length >= 2 || itensVf.length >= 2;
      if (estado === 'expl') estado = 'enun';
      continue;
    }
    if (RE_ANULADA.test(texto)) {
      anulada = true;
      alvo = null;
      continue;
    }
    if (estado === 'expl') {
      comentarioEstruturado ||= preservarExplicacao && /^resumo do conte[uú]do:?$/i.test(texto);
      // Em comentários estruturados, "Resposta correta: ..." é prosa.
      const g = !resposta && (!comentarioEstruturado || /^gabarito(?: oficial)?\s*:\s*(?:[A-E]|[VF](?:-[VF])+|certo|errado)$/i.test(texto))
        ? RE_GABARITO_INLINE.exec(texto)
        : null;
      if (g) resposta = g[1].trim();
      else explicacao.push(preservarExplicacao && original !== undefined ? original : texto);
      continue;
    }

    const g = RE_GABARITO_INLINE.exec(texto);
    if (g) {
      resposta = g[1].trim();
      alvo = null;
      continue;
    }

    const e = RE_EXPLICACAO.exec(texto);
    if (e) {
      estado = 'expl';
      const prefixoMd = original && RE_COMENTARIO_MD.exec(original);
      preservarExplicacao ||= Boolean(prefixoMd);
      const corpo = original && prefixoMd ? original.slice(prefixoMd[0].length) : e[1];
      if (corpo) explicacao.push(corpo);
      continue;
    }

    const marcada = RE_ALTERNATIVA.exec(texto);
    const solta = marcadoresSoltos.get(indice);
    const letra = marcada ? (marcada[1] ?? marcada[2]).toUpperCase() : solta?.letra;

    // Proposições seguidas de alternativas pertencem ao enunciado de múltipla escolha.
    if (itensVf.length > 0 && alternativas.length === 0) {
      if (letra === LETRAS[0]) {
        for (const item of itensVf) enunciado.push(`( ${item.marca || ' '} ) ${item.texto}`);
        itensVf.length = 0;
        alvo = null;
      }
    }

    const v = RE_ITEM_VF.exec(texto);
    if (v && alternativas.length === 0) {
      itensVf.push({ marca: v[1].toUpperCase(), texto: v[2].trim() });
      estado = 'alt';
      alvo = 'vf';
      continue;
    }

    if (letra && itensVf.length === 0) {
      if (letra === LETRAS[alternativas.length]) {
        alternativas.push({ letra, texto: marcada?.[3].trim() ?? solta!.texto });
        estado = 'alt';
        alvo = 'alt';
        continue;
      }
    }

    // Continuação da última alternativa / item VF, ou parte do enunciado.
    if (estado === 'alt' && alvo === 'alt' && alternativas.length > 0) {
      alternativas[alternativas.length - 1].texto += ' ' + texto;
    } else if (estado === 'alt' && alvo === 'vf' && itensVf.length > 0) {
      itensVf[itensVf.length - 1].texto += ' ' + texto;
    } else if (!bloquearTextoSolto) {
      enunciado.push(texto);
    }
  }

  return { enunciado, alternativas, itensVf, resposta, explicacao, preservarExplicacao, anulada };
}

function normalizarResposta(bruta: string, tipo: TipoQuestao, itensVf: ItemVf[]): string {
  const r = bruta.trim();
  if (/^\[?\s*(?:sem gabarito|ileg[ií]vel)\s*\]?\.?$/i.test(r)) return "";
  switch (tipo) {
    case 'fechada': {
      const m = /(?<![A-Za-zÀ-ÿ])([A-Ea-e])(?![A-Za-zÀ-ÿ])/.exec(r);
      return m ? m[1].toUpperCase() : '';
    }
    case 'certo_errado': {
      if (/errad/i.test(r)) return 'E';
      if (/certo/i.test(r)) return 'C';
      const m = /(?<![A-Za-zÀ-ÿ])([CE])(?![A-Za-zÀ-ÿ])/i.exec(r);
      return m ? m[1].toUpperCase() : '';
    }
    case 'vf': {
      const marcas: string[] = [];
      for (const token of r.split(/[^A-Za-zÀ-ÿ]+/).filter(Boolean)) {
        const t = token.toLowerCase();
        if (/^[vf]+$/.test(t)) marcas.push(...t.toUpperCase().split(''));
        else if (t.startsWith('verdadeir')) marcas.push('V');
        else if (t.startsWith('fals')) marcas.push('F');
      }
      if (marcas.length > 0) return marcas.join('-');
      if (itensVf.length > 0 && itensVf.every((i) => i.marca === 'V' || i.marca === 'F')) {
        return itensVf.map((i) => i.marca).join('-');
      }
      return '';
    }
    case 'discursiva':
      return r;
  }
}

function montarBruta(
  bloco: Bloco,
  gabaritoGlobal: Record<number, string>,
  caso: CasoCompartilhado | undefined,
): QuestaoBruta {
  const a = analisarLinhas(bloco.linhas, bloco.markdown);
  const enunciadoTexto = reflow(a.enunciado);
  const respostaGlobal = gabaritoGlobal[bloco.numero] ?? "";
  const respostaBruta = (a.resposta || respostaGlobal).trim();
  const anulada = a.anulada || RE_ANULADA.test(a.resposta) || RE_ANULADA.test(respostaGlobal);

  let tipo: TipoQuestao;
  if (a.alternativas.length >= 2) tipo = 'fechada';
  else if (a.itensVf.length >= 2) tipo = 'vf';
  else if (a.alternativas.length === 1) tipo = 'fechada';
  else if (RE_JULGUE.test(enunciadoTexto) || /^(?:certo|errado|[CE])\.?$/i.test(respostaBruta)) tipo = 'certo_errado';
  else if (/^[A-D]\.?$/i.test(respostaBruta)) tipo = 'fechada';
  else tipo = 'discursiva';

  const alternativas: Alternativa[] =
    tipo === 'vf'
      ? a.itensVf.map((it, i) => ({ letra: String.fromCharCode(65 + i), texto: it.texto }))
      : tipo === 'fechada'
        ? a.alternativas
        : [];

  return {
    numero: bloco.numero,
    tipo,
    enunciado: enunciadoTexto,
    alternativas,
    resposta: anulada ? "" : normalizarResposta(respostaBruta, tipo, a.itensVf),
    anulada,
    explicacao: a.preservarExplicacao ? a.explicacao.join('\n').trim() : reflow(a.explicacao),
    ...(bloco.area ? { area: bloco.area } : {}),
    ...(bloco.assunto ? { assunto: bloco.assunto } : {}),
    ...(bloco.tags?.length ? { tags: bloco.tags } : {}),
    casoCompartilhado: caso ? caso.texto : null,
    gapAntes: bloco.gapAntes,
    paginas: {
      ...bloco.paginas,
      inicioCaso: caso?.paginaInicio,
      figura: bloco.paginas.figura ?? caso?.paginaFigura,
    },
  };
}

/* ───────────── Auxiliares do laço principal ───────────── */

function temAlternativaAAdiante(linhas: Linha[], i: number): boolean {
  for (const linha of linhas.slice(i + 1).filter((l) => l.texto.trim() && l.texto.trim() !== MARCADOR_DIVISOR).slice(0, 40)) {
    const m = RE_ALTERNATIVA.exec(linha.texto);
    if (m && (m[1] ?? m[2]).toUpperCase() === 'A') return true;
  }
  return false;
}

/** Questão de múltipla escolha ainda sem alternativas, sem gabarito inline e que não é "julgue". */
function questaoAindaAberta(bloco: Bloco): boolean {
  if (bloco.linhas.some((l) => RE_GABARITO_INLINE.test(l))) return false;
  if (RE_JULGUE.test(bloco.linhas.join(' '))) return false;
  return analisarLinhas(bloco.linhas).alternativas.length < 2;
}

const ehParUnico = (t: string): boolean => t.length <= 12 && extrairPares(t).length === 1;

function iniciaGabaritoGlobal(linhas: Linha[], i: number): boolean {
  const t = linhas[i].texto;
  if (!RE_CABECALHO_GABARITO.test(t)) return false;
  const resto = t
    .replace(RE_CABECALHO_GABARITO, '')
    .replace(/\b(?:oficial|comentado|preliminar|definitivo)\b/gi, '')
    .trim()
    .replace(/^[:\-–—\s]+/, '');
  if (resto) return ehLinhaDePares(resto) || extrairPares(resto).length >= 3;

  const seguintes = linhas.slice(i + 1).filter((l) => l.texto.trim() && l.texto.trim() !== MARCADOR_DIVISOR).slice(0, 6).map((l) => l.texto);
  if (seguintes.some((s) => ehLinhaDePares(s))) return true;
  return seguintes.length >= 2 && ehParUnico(seguintes[0]) && ehParUnico(seguintes[1]);
}

function coletarGabarito(texto: string, destino: Record<number, string>): void {
  for (const [n, letra] of extrairPares(texto)) if (!(n in destino)) destino[n] = letra;
}

/* ───────────── Parser sequencial monotônico ───────────── */

export function parseQuestoes(linhas: Linha[], opcoes: OpcoesParse = {}): ResultadoParse {
  const saltoMax = Math.max(1, opcoes.saltoMaximo ?? 3);
  const proteger = opcoes.protegerListas ?? true;

  const blocos: Bloco[] = [];
  const gabaritoGlobal: Record<number, string> = {};
  const casos: CasoCompartilhado[] = [];
  let atual: Bloco | null = null;
  let ultimo = 0;
  let casoPendente: CasoPendente | null = null;
  let emGabarito = false;
  let fechadasComAlternativas = 0;
  let primeiroRejeitado: number | null = null;

  const fecharAtual = () => {
    if (atual && analisarLinhas(atual.linhas).alternativas.length >= 2) fechadasComAlternativas += 1;
  };

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const texto = linha.texto.trim();
    if (!texto) {
      if (atual && !casoPendente && !emGabarito && linha.markdownOriginal !== undefined) {
        (atual.markdown ??= new Map()).set(atual.linhas.length, linha.markdownOriginal);
        atual.linhas.push('');
      }
      continue;
    }
    if (texto === MARCADOR_DIVISOR) {
      if (atual && !casoPendente && !emGabarito) atual.linhas.push(texto);
      continue;
    }

    // 1) Seção de gabarito no fim do documento.
    if (emGabarito) {
      coletarGabarito(texto, gabaritoGlobal);
      continue;
    }
    if (opcoes.reconhecerMetadadosMarkdown) {
      const metadado = /^([^:]+):\s*(.*)$/.exec(texto);
      if (metadado) {
        const campo = normalizar(metadado[1].trim());
        const valor = metadado[2].trim();
        if (campo === 'tags') {
          if (atual && !casoPendente) {
            atual.tags = normalizarTagsQuestao([...(atual.tags ?? []), ...lerTagsQuestao(valor)]);
          }
          continue;
        }
        if (atual && !casoPendente && (campo === 'area' || campo === 'assunto')) {
          if (valor) atual[campo] ??= valor;
          continue;
        }
      }
    }
    if (ultimo > 0 && iniciaGabaritoGlobal(linhas, i)) {
      emGabarito = true;
      coletarGabarito(texto, gabaritoGlobal);
      continue;
    }
    // Gabarito em largura total na banda inferior da página.
    if (linha.banda === 'inferior' && ehLinhaDePares(texto)) {
      coletarGabarito(texto, gabaritoGlobal);
      continue;
    }

    // 2) Vinheta / caso clínico compartilhado: "Para responder às questões X a Y".
    const caso = RE_CASO_COMPARTILHADO.exec(texto);
    if (caso) {
      const de = parseInt(caso[1], 10);
      const ate = parseInt(caso[2], 10);
      if (de > ultimo && ate >= de && ate - de <= 15) {
        fecharAtual();
        atual = null;
        const resto = texto
          .replace(criarReCasoGlobal(), '')
          .replace(/^[\s,.:;–—-]+/, '')
          .replace(/^(?:considere|leia|use|utilize)\s+o\s+(?:caso|texto)(?:\s+cl[ií]nico)?(?:\s+(?:a\s+seguir|abaixo))?\s*[:,.]?\s*/i, '')
          .trim();
        casoPendente = {
          de,
          ate,
          linhas: resto ? [resto] : [],
          paginaInicio: linha.pagina,
          paginaFigura: RE_REF_IMAGEM.test(resto) ? linha.pagina : undefined,
        };
        continue;
      }
    }

    // 3) Início de questão — só aceito se respeitar a sequência.
    const c = detectarInicioQuestao(texto);
    if (c) {
      const n = c.numero;
      let aceitar = false;

      if (casoPendente) {
        aceitar = n === casoPendente.de;
      } else if (ultimo === 0) {
        aceitar =
          opcoes.numeroInicial != null
            ? n === opcoes.numeroInicial
            : n === 1 || (opcoes.aceitarPrimeiroNumero === true && c.forte);
        if (!aceitar && primeiroRejeitado === null) primeiroRejeitado = n;
      } else {
        const delta = n - ultimo;
        if (delta === 1) aceitar = true;
        else if (delta >= 2 && delta <= saltoMax) aceitar = c.forte || temAlternativaAAdiante(linhas, i);
      }

      // Falsos inícios: "1 mg", "2 dias" etc. e listas numeradas dentro do enunciado.
      if (aceitar && !c.forte) {
        if (RE_UNIDADE_APOS_NUMERO.test(c.resto)) aceitar = false;
        else if (
          proteger &&
          !casoPendente &&
          atual &&
          fechadasComAlternativas >= 2 &&
          questaoAindaAberta(atual)
        ) {
          aceitar = false;
        }
      }

      if (aceitar) {
        const gapAntes = ultimo > 0 && n > ultimo + 1;
        fecharAtual();
        if (casoPendente) {
          casos.push({
            de: casoPendente.de,
            ate: casoPendente.ate,
            texto: reflow(casoPendente.linhas),
            paginaInicio: casoPendente.paginaInicio,
            paginaFigura: casoPendente.paginaFigura,
          });
          casoPendente = null;
        }
        atual = {
          numero: n,
          linhas: c.resto ? [c.resto] : [],
          gapAntes,
          paginas: {
            inicio: linha.pagina,
            fim: linha.pagina,
            figura: RE_REF_IMAGEM.test(c.resto) ? linha.pagina : undefined,
          },
        };
        blocos.push(atual);
        ultimo = n;
        continue;
      }
    }

    // 4) Texto comum: pertence ao caso pendente ou à questão aberta.
    if (casoPendente) {
      casoPendente.linhas.push(texto);
      if (RE_REF_IMAGEM.test(texto)) casoPendente.paginaFigura ??= linha.pagina;
      if (casoPendente.linhas.length > 60) casoPendente = null; // descartado: o caso nunca terminou
    } else if (atual) {
      if (linha.markdownOriginal !== undefined) {
        (atual.markdown ??= new Map()).set(atual.linhas.length, linha.markdownOriginal);
      }
      atual.linhas.push(texto);
      atual.paginas.fim = Math.max(atual.paginas.fim, linha.pagina);
      if (RE_REF_IMAGEM.test(texto)) atual.paginas.figura ??= linha.pagina;
    }
  }

  // Documento que não começa em 1 (ex.: recorte da questão 21 em diante).
  if (blocos.length <= 2 && primeiroRejeitado !== null && opcoes.numeroInicial == null) {
    return parseQuestoes(linhas, { ...opcoes, numeroInicial: primeiroRejeitado });
  }

  const questoes = blocos.map((b) =>
    montarBruta(
      b,
      gabaritoGlobal,
      casos.find((k) => b.numero >= k.de && b.numero <= k.ate),
    ),
  );

  const gaps: number[] = [];
  const numeros = new Set(blocos.map((b) => b.numero));
  if (blocos.length > 0) {
    const min = blocos[0].numero;
    const max = blocos[blocos.length - 1].numero;
    for (let n = min; n <= max; n++) if (!numeros.has(n)) gaps.push(n);
  }

  return { questoes, gaps, casos, gabaritoGlobal };
}
