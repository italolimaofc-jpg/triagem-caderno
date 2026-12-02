export const MARCA_COMENTARIO = "§COMENTARIO§";

export const RX = {
  inicioQuestao: /^\s*Quest[aã]o\s+(\d{1,4})\b[\s:.\-–]*(.*)$/i,
  codigoId: /^\s*((?:\d\s?){8,11}\d)\s*$/,
  altDelim: /^\s*[-*•]?\s*\(?([A-Ea-e])\s*[\)\.\-–:]\s*(\S.*)?$/,
  altSolta: /^\s*([A-E])\s*$/,
  altEspaco: /^\s*([A-E])\s+(\S.*)$/,
  headerGab: /^\s*(#{1,3}\s*)?(gabarito|respostas?|resposta\s+correta)\b\s*:?/i,
  parGab: /(\d{1,4})\s*[-–:.)]?\s*(?:\*\*)?([A-E]|anulad[ao]|nula|\*)(?:\*\*)?(?=\s|$|\||,|;)/gi,
  gabLocal: /^\s*gabarito\s*:?\s*([A-E])\s*$/i,
  comentarioProf: /essa\s*quest[aã]o\s*possui\s*coment[aá]rio/i,
  refImagem: /\b(figura|imagem|foto|radiografia|ecg|eletrocardiograma|tomografia|ultrassonografia)\s+(abaixo|a\s+seguir|acima)|\[imagem\]|!\[.*?\]\(.*?\)/i,
};

export const RUIDO: RegExp[] = [
  /^\s*#{0,3}\s*page\s+\d+\s*$/i,
  /^\s*p[áa]gina\s+\d+(\s*(de|\/)\s*\d+)?\s*$/i,
  /^\s*\d+\s*\/\s*\d+\s*$/,
  /proibida\s+a?\s*venda/i,
  /medicina\s*livre/i,
  /(t\.me|telegram\.me)\/\S+/i,
  /^\s*@\w{4,}\s*$/,
  /^\s*(https?:\/\/|www\.)\S+\s*$/i,
  /^\s*\|?[\s:\-]+(\|[\s:\-]*)+$/,
  /^\s*<!--.*-->\s*$/,
];
