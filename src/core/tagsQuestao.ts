// Keep these limits and key normalization in sync with Caderno's public-tags.ts.
export const MAX_TAGS_QUESTAO = 10;
export const MAX_TAMANHO_TAG = 40;

export function normalizarTagsQuestao(entradas: readonly string[]): string[] {
  const tags = new Map<string, string>();
  for (const entrada of entradas) {
    const rotulo = entrada.normalize("NFC").replace(/\s+/g, " ").trim();
    if (!rotulo || [...rotulo].length > MAX_TAMANHO_TAG) continue;
    const chave = rotulo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[A-Z]/g, (letra) => letra.toLowerCase());
    if (!chave || tags.has(chave)) continue;
    tags.set(chave, rotulo);
    if (tags.size === MAX_TAGS_QUESTAO) break;
  }
  return [...tags.values()];
}

export function lerTagsQuestao(texto: string): string[] {
  return normalizarTagsQuestao(texto.split(";"));
}
