import { z } from 'zod';
import { MAX_TAGS_QUESTAO, MAX_TAMANHO_TAG } from './core/tagsQuestao';

/* ───────────── Tipos de questão ───────────── */

export type TipoQuestao = 'fechada' | 'certo_errado' | 'vf' | 'discursiva';

export const TIPOS_QUESTAO: { valor: TipoQuestao; rotulo: string }[] = [
  { valor: 'fechada', rotulo: 'Múltipla escolha' },
  { valor: 'certo_errado', rotulo: 'Certo ou Errado' },
  { valor: 'vf', rotulo: 'Verdadeiro ou Falso' },
  { valor: 'discursiva', rotulo: 'Discursiva' },
];

export type Dificuldade = '' | 'facil' | 'media' | 'dificil';

export const DIFICULDADES: { valor: Dificuldade; rotulo: string }[] = [
  { valor: '', rotulo: 'Não definida' },
  { valor: 'facil', rotulo: 'Fácil' },
  { valor: 'media', rotulo: 'Média' },
  { valor: 'dificil', rotulo: 'Difícil' },
];

/* ───────────── Avisos ───────────── */

export type Aviso =
  | 'SEM_GABARITO'
  | 'SEM_ALTERNATIVAS'
  | 'ALTERNATIVAS_INCOMPLETAS'
  | 'ENUNCIADO_CURTO'
  | 'GAP_NUMERACAO'
  | 'CONFLITO_AREA'
  | 'SEM_AREA'
  | "REF_IMAGEM"
  | "TRECHO_ILEGIVEL";

export const TODOS_AVISOS: Aviso[] = [
  'CONFLITO_AREA',
  'GAP_NUMERACAO',
  'SEM_GABARITO',
  'SEM_ALTERNATIVAS',
  'ALTERNATIVAS_INCOMPLETAS',
  'ENUNCIADO_CURTO',
  'SEM_AREA',
  'REF_IMAGEM',
  "TRECHO_ILEGIVEL",
];

/* ───────────── Dicionários ───────────── */

export type PrioridadeTag = 'especifica' | 'normal';

export interface MapeamentoArea {
  tag: string;
  area: string;
  prioridade: PrioridadeTag;
  origem?: 'catalogo';
}

export interface MapeamentoAssunto {
  tag: string;
  assunto: string;
  area?: string;
  origem?: 'catalogo';
}

/* ───────────── Questão ───────────── */

export interface Alternativa {
  letra: string;
  texto: string;
}

export interface IntervaloPaginas {
  inicio: number;
  fim: number;
  inicioCaso?: number;
  figura?: number;
}

export interface FonteQuestao {
  loteId: string;
  nomeArquivo: string;
  numeroOriginal: number;
  versao?: string;
  metodo: "pdf" | "ocr" | "texto" | "misto" | "markdown";
  arquivoId?: string;
  paginas?: IntervaloPaginas;
}

export interface LotePdf {
  loteId: string;
  arquivoId: string;
  nomeArquivo: string;
  totalPaginas: number;
  paginasSuspeitas: number[];
  paginasOcr: number[];
  paginasMarkdown: number[];
  numerosConhecidos: number[];
  dadosId?: string;
  substituirAoImportar?: boolean;
}

export interface RecorteQuestao {
  arquivoId: string;
  pagina: number;
}

export interface AlvoGabarito {
  loteId: string;
  versao: string;
}

export interface OrigemGabarito extends AlvoGabarito {
  operacaoId: string;
  arquivo: string;
  linha: number;
  pagina?: number;
}

export interface EstadoResposta {
  resposta: string;
  anulada?: boolean;
  origemGabarito?: OrigemGabarito;
}

export interface AplicacaoGabarito {
  id: string;
  arquivo: string;
  alvo: AlvoGabarito;
  alteracoes: {
    questaoId: string;
    numero: number;
    antes: EstadoResposta;
    depois: Pick<EstadoResposta, "resposta" | "anulada">;
  }[];
}

export interface Questao {
  id: string;
  numero: number | null;
  tipo: TipoQuestao;
  area: string;
  assunto: string;
  instituicao: string;
  ano: number | null;
  dificuldade: Dificuldade;
  enunciado: string;
  alternativas: Alternativa[];
  resposta: string;
  explicacao: string;
  /** Tags temáticas da questão, não são palavras-chave dos dicionários. */
  tags?: string[];
  /** Campos internos (não exportados). */
  avisos: Aviso[];
  areasCandidatas: string[];
  casoCompartilhado: boolean;
  anulada?: boolean;
  origemGabarito?: OrigemGabarito;
  extracaoRevisada?: boolean;
  figuraIndispensavel?: boolean;
  fonte?: FonteQuestao;
  recortes?: RecorteQuestao[];
}

/** Saída bruta do parser, antes de área/assunto/banca/avisos. */
export interface QuestaoBruta {
  numero: number;
  tipo: TipoQuestao;
  enunciado: string;
  alternativas: Alternativa[];
  resposta: string;
  explicacao: string;
  casoCompartilhado: string | null;
  area?: string;
  assunto?: string;
  tags?: string[];
  gapAntes: boolean;
  paginas?: IntervaloPaginas;
  anulada?: boolean;
}

/* ───────────── Configuração ───────────── */

export interface Config {
  areaPadrao: string;
  assuntoPadrao: string;
  instituicaoPadrao: string;
  anoPadrao: number | null;
  alternativasEsperadas: 4 | 5;
  dicionarioArea: MapeamentoArea[];
  dicionarioAssunto: MapeamentoAssunto[];
  seguirCatalogo?: boolean;
  catalogoAssuntos: string[];
  /** Maior salto aceito entre questões consecutivas (3 = pode faltar até 2). */
  saltoMaximo: number;
  /** Número da primeira questão do arquivo (null = detectar). */
  numeroInicial: number | null;
}

export const DICIONARIO_AREA_PADRAO: MapeamentoArea[] = [
  { tag: 'apendicite', area: 'Cirurgia Geral', prioridade: 'especifica' },
  { tag: 'colecistite', area: 'Cirurgia Geral', prioridade: 'especifica' },
  { tag: 'hernia', area: 'Cirurgia Geral', prioridade: 'especifica' },
  { tag: 'abdome agudo', area: 'Cirurgia Geral', prioridade: 'normal' },
  { tag: 'laparotomia', area: 'Cirurgia Geral', prioridade: 'normal' },
  { tag: 'pre-natal', area: 'Ginecologia e Obstetrícia', prioridade: 'especifica' },
  { tag: 'gestante', area: 'Ginecologia e Obstetrícia', prioridade: 'normal' },
  { tag: 'gestacao', area: 'Ginecologia e Obstetrícia', prioridade: 'normal' },
  { tag: 'recem-nascido', area: 'Pediatria', prioridade: 'especifica' },
  { tag: 'lactente', area: 'Pediatria', prioridade: 'normal' },
  { tag: 'crianca', area: 'Pediatria', prioridade: 'normal' },
  { tag: 'diabetes', area: 'Clínica Médica', prioridade: 'normal' },
  { tag: 'hipertensao', area: 'Clínica Médica', prioridade: 'normal' },
  { tag: 'vigilancia epidemiologica', area: 'Medicina Preventiva', prioridade: 'normal' },
];

export const CONFIG_PADRAO: Config = {
  areaPadrao: '',
  assuntoPadrao: '',
  instituicaoPadrao: '',
  anoPadrao: null,
  alternativasEsperadas: 5,
  dicionarioArea: DICIONARIO_AREA_PADRAO,
  dicionarioAssunto: [],
  catalogoAssuntos: [],
  saltoMaximo: 3,
  numeroInicial: null,
};

/* ───────────── Leitura de PDF / linhas ───────────── */

export interface ItemTexto {
  str: string;
  x: number;
  /** Linha de base, medida a partir do topo da página. */
  y: number;
  w: number;
  h: number;
  pagina: number;
}

export type OrientacaoLinha = 'vertical' | 'horizontal';

/** Linha vetorial do PDF, em coordenadas de viewport (origem no topo-esquerdo, como ItemTexto). */
export interface LinhaGrafica {
  orientacao: OrientacaoLinha;
  /** x1 <= x2 e y1 <= y2. Vertical: x1 === x2. Horizontal: y1 === y2. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  comprimento: number;
  pagina: number;
}

export interface PaginaLida {
  numero: number;
  largura: number;
  altura: number;
  itens: ItemTexto[];
  linhasGraficas?: LinhaGrafica[];
}

export type BandaPagina = 'superior' | 'central' | 'inferior';

export interface Linha {
  texto: string;
  markdownOriginal?: string;
  pagina: number;
  y: number;
  x: number;
  banda: BandaPagina;
  coluna: 0 | 1 | null;
}

/* ───────────── Auditoria ───────────── */

export interface Auditoria {
  total: number;
  primeiro: number | null;
  ultimo: number | null;
  intervalo: string;
  gaps: number[];
  duplicadas: number[];
  semNumero: number;
  comGabarito: number;
  gabaritaveis: number;
  taxaGabarito: number | null;
  textoGabarito: string;
  comAvisos: number;
  porTipo: Record<TipoQuestao, number>;
  paginasSemTexto: number[];
}

/* ───────────── Esquema de exportação (Zod discriminado) ───────────── */

const alternativaSchema = z.object({ letra: z.string().min(1), texto: z.string().min(1) });

const baseSchema = z.object({
  area: z.string(),
  assunto: z.string(),
  instituicao: z.string(),
  ano: z.number().int().min(1990).max(2026).nullable(),
  dificuldade: z.enum(['', 'facil', 'media', 'dificil']),
  enunciado: z.string().min(1),
  explicacao: z.string(),
  tags: z.array(z.string().refine((tag) => tag.trim().length > 0 && [...tag].length <= MAX_TAMANHO_TAG)).max(MAX_TAGS_QUESTAO).optional(),
  imagens: z.array(z.string().startsWith("data:image/png;base64,")).optional(),
});

export const questaoExportSchema = z.discriminatedUnion('tipo', [
  baseSchema.extend({
    tipo: z.literal('fechada'),
    alternativas: z.array(alternativaSchema).min(2).max(5),
    resposta: z.string(),
  }),
  baseSchema.extend({
    tipo: z.literal('certo_errado'),
    alternativas: z.array(alternativaSchema).length(0),
    resposta: z.enum(['C', 'E']).or(z.literal('')),
  }),
  baseSchema.extend({
    tipo: z.literal('vf'),
    alternativas: z.array(alternativaSchema).min(2),
    resposta: z.string(),
  }),
  baseSchema.extend({
    tipo: z.literal('discursiva'),
    alternativas: z.array(alternativaSchema).length(0),
    resposta: z.string(),
    resposta_modelo: z.string().optional(),
  }),
]);

export type QuestaoExport = z.infer<typeof questaoExportSchema>;
