import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, type QuestaoBruta } from '../types';
import { EXEMPLOS_DICIONARIOS, preencherDicionariosComExemplos } from '../core/exemplosDicionarios';
import { montarQuestoes } from '../core/montar';

const configuracao = { ...CONFIG_PADRAO, ...preencherDicionariosComExemplos(CONFIG_PADRAO) };

function classificar(enunciado: string) {
  const bruta: QuestaoBruta = {
    numero: 1, tipo: 'fechada', enunciado, alternativas: [],
    resposta: '', explicacao: '', casoCompartilhado: null, gapAntes: false,
  };
  return montarQuestoes([bruta], configuracao)[0];
}

describe('exemplos dos dicionários de áreas e assuntos', () => {
  it.each(EXEMPLOS_DICIONARIOS)('cadastra %s nos dois dicionários', (tag, area, assunto) => {
    expect(classificar('Questão sobre ' + tag)).toMatchObject({ area, assunto });
  });

  it('prioriza especialidade e assunto mais específicos quando expressões coincidem', () => {
    expect(classificar('Recém-nascido com icterícia neonatal.')).toMatchObject({
      area: 'Neonatologia', assunto: 'Icterícia',
    });
    expect(classificar('Gestante com diabetes mellitus gestacional.')).toMatchObject({
      area: 'Obstetrícia', assunto: 'Diabetes gestacional',
    });
  });

  it('preserva regras personalizadas, é idempotente e não altera os arrays de origem', () => {
    const customArea = { tag: 'HIPERTENSÃO ARTERIAL', area: 'Minha área', prioridade: 'especifica' as const };
    const customAssunto = { tag: 'Hipertensão arterial', assunto: 'Meu assunto' };
    const original = {
      dicionarioArea: [...CONFIG_PADRAO.dicionarioArea, customArea],
      dicionarioAssunto: [customAssunto],
    };
    const resultado = preencherDicionariosComExemplos(original);
    expect(resultado.dicionarioArea.filter(({ tag }) => tag.toLowerCase() === 'hipertensão arterial')).toEqual([customArea]);
    expect(resultado.dicionarioAssunto[0]).toBe(customAssunto);
    expect(resultado.dicionarioArea.filter(({ area }) => area === 'Clínica Médica')).toEqual([]);
    expect(original.dicionarioArea).toHaveLength(CONFIG_PADRAO.dicionarioArea.length + 1);
    expect(original.dicionarioAssunto).toEqual([customAssunto]);
    expect(preencherDicionariosComExemplos(resultado)).toEqual(resultado);
  });
});
