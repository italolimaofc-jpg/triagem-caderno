export type Letra = "A" | "B" | "C" | "D" | "E";
export type Dificuldade = "Fácil" | "Média" | "Difícil";

export interface Item {
  str: string; x: number; y: number; w: number; h: number;
  bold: boolean; page: number;
}

export interface Linha {
  text: string;
  page: number;
  y: number;
  x0: number;
  bold: boolean;
  segmentos: string[];
  segmentosBold: string[];
}

export type Status =
  | "OK"
  | "SEM_GABARITO" | "ANULADA" | "GABARITO_INVALIDO"
  | "ALT_FALTANDO" | "REF_IMAGEM"
  | "NUM_DUPLICADO" | "FORA_DE_ORDEM"
  | "DESCARTADA_SEM_ENUNCIADO" | "DESCARTADA_SEM_ALTERNATIVAS"
  | "DESCARTADA_MANUAL";

export interface QuestaoBruta {
  numero: number;
  tags: string[];
  enunciado: string;
  alternativas: string[];
  codigoId?: string;
  temComentarioProf: boolean;
  respostaLocal?: Letra;
  paginaIni: number;
}

export interface Questao extends QuestaoBruta {
  uid: string;
  arquivo: string;
  resposta: Letra | null;
  status: Status[];
  editada: boolean;
  original?: Pick<Questao, "enunciado" | "alternativas" | "resposta" | "area" | "assunto" | "dificuldade">;
  area: string;
  assunto: string;
  dificuldade: Dificuldade;
  instituicao: string | null;
  ano: number | null;
}

export interface Config {
  areaPadrao: string;
  dificuldadePadrao: Dificuldade;
  instituicaoPadrao: string | null;
  anoPadrao: number | null;
  dicionarioArea: Record<string, string>;
}

export interface QuestaoExport {
  tipo: "fechada";
  area: string; assunto: string;
  instituicao: string | null; ano: number | null;
  dificuldade: Dificuldade;
  enunciado: string; alternativas: string[];
  resposta: Letra | null;
  explicacao: null;
}
