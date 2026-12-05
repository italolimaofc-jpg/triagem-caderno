import { z } from "zod";
import catalogoInicial from "./catalogo-inicial.json";

const nome = z.string().trim().min(1);
const rotulo = z.strictObject({ nome, aliases: z.array(nome) });
const esquema = z.strictObject({
  versao: z.literal(1),
  areas: z.array(rotulo.extend({ assuntos: z.array(rotulo) })),
  instituicoes: z.array(rotulo),
});

export type Catalogo = z.infer<typeof esquema>;
type Rotulo = z.infer<typeof rotulo>;

function semAmbiguidade(rotulos: Rotulo[]): boolean {
  const nomes = rotulos.flatMap((item) => [item.nome, ...item.aliases]);
  return new Set(nomes).size === nomes.length;
}

export function lerCatalogo(dados: unknown): Catalogo {
  const catalogo = esquema.parse(dados);
  if (
    !semAmbiguidade(catalogo.areas) ||
    !semAmbiguidade(catalogo.instituicoes) ||
    catalogo.areas.some((area) => !semAmbiguidade(area.assuntos))
  ) {
    throw new Error("O catálogo contém nomes ou aliases repetidos no mesmo grupo.");
  }
  return catalogo;
}

export const CATALOGO_INICIAL = lerCatalogo(catalogoInicial);

function encontrar<T extends Rotulo>(itens: T[], valor: string): T | undefined {
  const termo = valor.trim();
  return itens.find((item) => item.nome === termo || item.aliases.includes(termo));
}

export function assuntosDaArea(catalogo: Catalogo, area: string): Rotulo[] | undefined {
  return encontrar(catalogo.areas, area)?.assuntos;
}

export function resolverRotulos<T extends { area: string; assunto: string; instituicao: string }>(
  catalogo: Catalogo,
  campos: T,
): T {
  const area = encontrar(catalogo.areas, campos.area);
  return {
    ...campos,
    area: area?.nome ?? campos.area,
    assunto: encontrar(area?.assuntos ?? [], campos.assunto)?.nome ?? campos.assunto,
    instituicao: encontrar(catalogo.instituicoes, campos.instituicao)?.nome ?? campos.instituicao,
  };
}
