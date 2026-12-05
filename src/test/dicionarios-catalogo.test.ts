import { describe, expect, it } from 'vitest';
import { CATALOGO_INICIAL } from '../core/catalogo';
import { gerarDicionariosDoCatalogo, vincularDicionarios } from '../core/dicionariosCatalogo';
import { montarQuestoes } from '../core/montar';
import { CONFIG_PADRAO, type QuestaoBruta } from '../types';

const vinculados = vincularDicionarios(CONFIG_PADRAO, CATALOGO_INICIAL);
const cfg = { ...CONFIG_PADRAO, ...vinculados };
function classificar(enunciado: string, distrator = '') {
  const b: QuestaoBruta = {
    numero: 1, enunciado, alternativas: distrator ? [{ letra: 'A', texto: distrator }] : [],
    explicacao: '', resposta: '', tipo: 'fechada', casoCompartilhado: null, gapAntes: false,
  };
  return montarQuestoes([b], cfg)[0];
}
describe('dicionários vinculados ao Banco Público', () => {
  it('gera regras em pares oficiais e omite palavras compartilhadas e áreas inexistentes', () => {
    const { dicionarioArea, dicionarioAssunto } = gerarDicionariosDoCatalogo(CATALOGO_INICIAL);
    expect(dicionarioArea.length).toBeGreaterThan(90);
    for (const r of dicionarioAssunto) {
      expect(CATALOGO_INICIAL.areas.find((a) => a.nome === r.area)?.assuntos.some((s) => s.nome === r.assunto)).toBe(true);
      expect(dicionarioArea.find((a) => a.tag === r.tag)?.area).toBe(r.area);
    }
    expect(dicionarioArea.find((r) => r.tag === 'puberdade')).toBeUndefined();
    expect(dicionarioArea.find((r) => r.tag === 'sindrome nefrotica')).toBeUndefined();
    expect(dicionarioArea.some((r) => r.area === 'Endocrinologia' || r.area === 'Clínica Médica')).toBe(false);
  });
  it('classifica pelo enunciado e mantém o assunto na área escolhida', () => {
    expect(classificar('Paciente com hipertensão arterial.', 'Diabetes gestacional')).toMatchObject({
      area: 'Cardiologia', assunto: 'Hipertensão Arterial (HAS)',
    });
    expect(classificar('Gestante com diabetes mellitus gestacional.')).toMatchObject({
      area: 'Obstetrícia', assunto: 'Diabetes gestacional',
    });
    expect(classificar('Avalie a situação.', 'Diabetes gestacional')).toMatchObject({ area: '', assunto: '' });
    expect(classificar('Diabetes mellitus em paciente adulto.')).toMatchObject({ area: '', assunto: '' });
  });
  it('atualiza vínculos removidos ou renomeados preservando regras do usuário', () => {
    const manual = { tag: 'minha tag', area: 'Minha área', prioridade: 'normal' as const };
    const ativo = { ...vinculados, dicionarioArea: [...vinculados.dicionarioArea, manual] };
    const outro = { ...CATALOGO_INICIAL, areas: [{ nome: 'Cardiologia', aliases: [], assuntos: [
      { nome: 'Novo tópico cardíaco', aliases: ['Tópico cardíaco antigo'] },
    ] }] };
    const novo = vincularDicionarios(ativo, outro);
    expect(novo.dicionarioArea).toContainEqual(manual);
    expect(novo.dicionarioAssunto.find((r) => r.tag === 'topico cardiaco antigo')).toMatchObject({
      assunto: 'Novo tópico cardíaco', area: 'Cardiologia',
    });
    expect(novo.dicionarioArea.some((r) => r.tag === 'diabetes gestacional')).toBe(false);
    expect(vincularDicionarios(novo, outro)).toEqual(novo);
    expect(vincularDicionarios(novo, { ...outro, areas: [] })).toBe(novo);
  });
});
