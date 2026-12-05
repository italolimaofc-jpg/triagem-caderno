import { DICIONARIO_AREA_PADRAO, type Config, type MapeamentoArea, type MapeamentoAssunto, type PrioridadeTag } from '../types';
import { normalizar } from './regex';

type Exemplo = readonly [tag: string, area: string, assunto: string, prioridade?: PrioridadeTag];

// Mantenha primeiro as expressões específicas que também contêm uma tag mais ampla.
export const EXEMPLOS_DICIONARIOS: readonly Exemplo[] = [
  ['hipertensão arterial infantil', 'Pediatria', 'Hipertensão infantil'],
  ['hipertensão infantil', 'Pediatria', 'Hipertensão infantil'],
  ['hipertensão arterial gestacional', 'Obstetrícia', 'Síndromes hipertensivas da gestação'],
  ['hipertensão gestacional', 'Obstetrícia', 'Síndromes hipertensivas da gestação'],
  ['pré-eclâmpsia', 'Obstetrícia', 'Síndromes hipertensivas da gestação'],
  ['diabetes mellitus gestacional', 'Obstetrícia', 'Diabetes gestacional'],
  ['diabetes gestacional', 'Obstetrícia', 'Diabetes gestacional'],
  ['hipertensão arterial', 'Cardiologia', 'Hipertensão Arterial (HAS)', 'normal'],
  ['insuficiência cardíaca aguda', 'Cardiologia', 'Insuficiência Cardíaca Aguda'],
  ['fibrilação atrial', 'Cardiologia', 'Fibrilação atrial'],
  ['diabetes mellitus', 'Endocrinologia', 'Diabetes mellitus', 'normal'],
  ['cetoacidose diabética', 'Endocrinologia', 'Diabetes mellitus'],
  ['hipotireoidismo primário', 'Endocrinologia', 'Hipotireoidismo'],
  ['tireoidite de hashimoto', 'Endocrinologia', 'Hipotireoidismo'],
  ['bronquiolite', 'Pediatria', 'Bronquiolite'],
  ['crise febril', 'Pediatria', 'Crises febris e síndromes epilépticas'],
  ['asma na infância', 'Pediatria', 'Asma na infância e adolescência'],
  ['invaginação intestinal', 'Pediatria', 'Invaginação intestinal'],
  ['estenose hipertrófica do piloro', 'Pediatria', 'Estenose hipertrófica do piloro'],
  ['diarreia aguda na criança', 'Pediatria', 'Diarreia aguda na criança e o adolescente'],
  ['transtorno do espectro autista', 'Pediatria', 'Transtorno do espectro autista (TEA)'],
  ['sífilis congênita', 'Neonatologia', 'Sífilis congênita'],
  ['icterícia neonatal', 'Neonatologia', 'Icterícia'],
  ['encefalopatia hipóxico-isquêmica', 'Neonatologia', 'Anóxia perinatal e encefalopatia hipóxico-isquêmica'],
  ['hanseníase', 'Dermatologia', 'Hanseníase'],
  ['carcinoma basocelular', 'Dermatologia', 'Tumores cutâneos'],
  ['melanoma cutâneo', 'Dermatologia', 'Tumores cutâneos'],
  ['dermatite atópica', 'Dermatologia', 'Dermatoses Eczematosas'],
  ['leishmaniose tegumentar', 'Dermatologia', 'Leishmaniose tegumentar'],
  ['pênfigo vulgar', 'Dermatologia', 'Dermatoses Vesicobolhosas'],
  ['endometriose', 'Ginecologia', 'Endometriose'],
  ['síndrome dos ovários policísticos', 'Ginecologia', 'Síndrome dos ovários policísticos (SOP)'],
  ['câncer de endométrio', 'Ginecologia', 'Câncer de endométrio'],
  ['doença inflamatória pélvica', 'Ginecologia', 'Doença inflamatória pélvica (DIP)'],
  ['hemorragia pós-parto', 'Obstetrícia', 'Hemorragia pós-parto'],
  ['cardiotocografia', 'Obstetrícia', 'Cardiotocografia', 'normal'],
  ['ruptura prematura de membranas', 'Obstetrícia', 'Ruptura prematura de membranas'],
  ['síndrome nefrótica', 'Nefrologia', 'Glomerulopatias (Síndrome nefrótica e nefrítica)', 'normal'],
  ['lesão renal aguda', 'Nefrologia', 'Lesão renal aguda', 'normal'],
];

type Dicionarios = Pick<Config, 'dicionarioArea' | 'dicionarioAssunto'>;
const chave = (valor: string) => normalizar(valor).trim().replace(/\s+/g, ' ');
const GENERICOS_ANTIGOS = new Set(['diabetes', 'hipertensao']);

function regraGenericaAntiga(regra: MapeamentoArea): boolean {
  return regra.prioridade === 'normal' &&
    chave(regra.area) === 'clinica medica' &&
    GENERICOS_ANTIGOS.has(chave(regra.tag));
}

function adicionarAusentes<T extends { tag: string }>(atuais: T[], exemplos: T[]): T[] {
  const conhecidas = new Set(atuais.map(({ tag }) => chave(tag)));
  return [...atuais, ...exemplos.filter(({ tag }) => !conhecidas.has(chave(tag)))];
}

export function preencherDicionariosComExemplos(config: Dicionarios): Dicionarios {
  const areas: MapeamentoArea[] = EXEMPLOS_DICIONARIOS.map(([tag, area, , prioridade = 'especifica']) => ({ tag, area, prioridade }));
  const assuntos: MapeamentoAssunto[] = EXEMPLOS_DICIONARIOS.map(([tag, , assunto]) => ({ tag, assunto }));
  const atuais = config.dicionarioArea.filter((m) => !regraGenericaAntiga(m));
  // Contextos de fábrica como “recém-nascido” não devem roubar a precedência
  // de um diagnóstico exato. A ordem relativa das regras personalizadas não muda.
  const deFabrica = (m: MapeamentoArea) => DICIONARIO_AREA_PADRAO.some((item) =>
    item.tag === m.tag && item.area === m.area && item.prioridade === m.prioridade,
  );
  const novas = adicionarAusentes(atuais, areas).slice(atuais.length);
  return {
    dicionarioArea: [
      ...atuais.filter((m) => !deFabrica(m)),
      ...novas,
      ...atuais.filter(deFabrica),
    ],
    dicionarioAssunto: adicionarAusentes(config.dicionarioAssunto, assuntos),
  };
}
