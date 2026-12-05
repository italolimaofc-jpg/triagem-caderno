import { DICIONARIO_AREA_PADRAO, type Config, type MapeamentoArea, type MapeamentoAssunto } from '../types';
import { EXEMPLOS_DICIONARIOS } from './exemplosDicionarios';
import type { Catalogo } from './catalogo';
import { normalizar } from './regex';

type Par = { area: string; assunto: string };
type Dicionarios = Pick<Config, 'dicionarioArea' | 'dicionarioAssunto'>;
const chave = (s: string) => normalizar(s).trim().replace(/\s+/g, ' ');
const chavePar = (p: Par) => JSON.stringify([chave(p.area), chave(p.assunto)]);
const bloqueadas = new Set(['puberdade', 'ictericia', 'itu', 'tuberculose', 'diabetes', 'hipertensao']);
const termosAvulsos = new Set(['anticoncepcao', 'amenorreia', 'climaterio', 'coqueluche',
  'dismenorreia', 'endometriose', 'infertilidade', 'imunizacao', 'bronquiolite', 'hanseniase',
  'dermatomicoses', 'dermatoviroses', 'dermatozoonoses', 'farmacodermias', 'cardiotocografia',
  'apendicite', 'invaginacao']);
const semParenteses = (s: string) => s.replace(/\s*\([^()]*\)\s*$/, '').trim();

export function gerarDicionariosDoCatalogo(catalogo: Catalogo): Dicionarios {
  const nomes = new Map<string, Par | null>();
  const candidatos = new Map<string, Map<string, Par>>();
  const indexar = (par: Par, area: string, assunto: string) => {
    const k = chavePar({ area, assunto });
    if (!nomes.has(k)) nomes.set(k, par);
    else {
      const anterior = nomes.get(k);
      if (anterior && chavePar(anterior) !== chavePar(par)) nomes.set(k, null);
    }
  };
  const incluir = (tag: string, par: Par, curado = false) => {
    const k = chave(tag);
    if (k.length < 4 || bloqueadas.has(k)) return;
    let pares = candidatos.get(k);
    const valido = curado || k.includes(' ') || termosAvulsos.has(k);
    if (!pares) candidatos.set(k, pares = new Map());
    // Index ambiguous labels even when they are too generic to add as a keyword alone.
    pares.set(chavePar(par), par);
    if (valido) permitidas.add(k);
  };
  const permitidas = new Set<string>();
  for (const area of catalogo.areas) {
    for (const assunto of area.assuntos) {
      const par = { area: area.nome, assunto: assunto.nome };
      for (const rotulo of [assunto.nome, ...assunto.aliases]) {
        for (const nomeArea of [area.nome, ...area.aliases]) indexar(par, nomeArea, rotulo);
        incluir(rotulo, par);
        incluir(semParenteses(rotulo), par);
      }
    }
  }
  for (const [tag, area, assunto] of EXEMPLOS_DICIONARIOS) {
    const par = nomes.get(chavePar({ area, assunto }));
    if (par) incluir(tag, par, true);
  }
  const ordenados = [...candidatos.entries()]
    .filter(([tag, pares]) => permitidas.has(tag) && pares.size === 1)
    .sort(([a], [b]) => b.length - a.length || a.localeCompare(b, 'pt-BR'));
  const dicionarioArea: MapeamentoArea[] = [], dicionarioAssunto: MapeamentoAssunto[] = [];
  for (const [tag, pares] of ordenados) {
    const { area, assunto } = pares.values().next().value!;
    dicionarioArea.push({ tag, area, prioridade: 'especifica', origem: 'catalogo' });
    dicionarioAssunto.push({ tag, area, assunto, origem: 'catalogo' });
  }
  return { dicionarioArea, dicionarioAssunto };
}

export function vincularDicionarios(config: Dicionarios, catalogo: Catalogo): Dicionarios {
  const gerados = gerarDicionariosDoCatalogo(catalogo);
  // A failed or empty response must not clear the last usable dictionary.
  if (!gerados.dicionarioArea.length) return config;
  const areas = config.dicionarioArea.filter((r) => r.origem !== 'catalogo');
  const assuntos = config.dicionarioAssunto.filter((r) => r.origem !== 'catalogo');
  const deFabrica = (m: MapeamentoArea) => DICIONARIO_AREA_PADRAO.some((item) =>
    item.tag === m.tag && item.area === m.area && item.prioridade === m.prioridade,
  );
  const manuais = areas.filter((m) => !deFabrica(m));
  const usadas = new Set([...manuais, ...assuntos].map((r) => chave(r.tag)));
  const oficiais = gerados.dicionarioArea.filter((r) => !usadas.has(chave(r.tag)));
  const tagsOficiais = new Set(oficiais.map((r) => chave(r.tag)));
  const padroes = areas.filter(deFabrica).filter((r) =>
    r.area !== 'Clínica Médica' && !tagsOficiais.has(chave(r.tag)),
  );
  return {
    dicionarioArea: [...manuais, ...oficiais, ...padroes],
    dicionarioAssunto: [...assuntos, ...gerados.dicionarioAssunto.filter((r) => tagsOficiais.has(chave(r.tag)))],
  };
}
