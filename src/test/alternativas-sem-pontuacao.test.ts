import { describe, expect, it } from 'vitest';
import { MARCADOR_DIVISOR } from '../core/divisores';
import { parseQuestoes } from '../core/parser/parseQuestoes';

const ler = (textos: string[], numeroInicial?: number) =>
  parseQuestoes(textos.map((texto, i) => ({
    texto, pagina: i < 7 ? 1 : 2, x: 0, y: i, banda: 'central', coluna: null,
  })), { numeroInicial });

describe('alternativas sem pontuação no PDF', () => {
  it('preserva gabarito C/E literal de múltipla escolha e não incorpora a nota do site', () => {
    const r = ler([
      'Questão 1', 'A primeira frase faz parte do enunciado.', 'Qual alternativa está correta?',
      'A Primeira opção', 'B Segunda opção', 'C Terceira opção',
      'continuação da opção C', 'D Quarta opção', 'E Quinta opção',
      'Essa questão po ssui co mentário do pro fesso r no site 4 00018 5692',
      'Questão 2', 'Essa questão po ssui co mentário do pro fesso r no site 4 00000 001',
      'Outro enunciado?', 'A Primeiro texto', 'B Segundo texto',
      'C Terceiro texto', 'D Quarto texto', 'E Quinto texto', 'Respostas:', '1 C 2 E',
    ]);
    expect(r.questoes.map(({ tipo, resposta, alternativas }) => [tipo, resposta, alternativas.length])).toEqual([
      ['fechada', 'C', 5], ['fechada', 'E', 5],
    ]);
    expect(r.questoes[0].enunciado).toContain('A primeira frase');
    expect(r.questoes[0].alternativas[2].texto).toBe('Terceira opção continuação da opção C');
    expect(r.questoes[0].alternativas[4].texto).toBe('Quinta opção');
  });

  it('não converte itens de associação em V/F quando aparecem escolhas na página seguinte', () => {
    const { questoes: [q] } = ler([
      'Questão 8', 'Relacione as colunas.', '(1) Item um.', '(2) Item dois.',
      '( ) Descrição um.', '( ) Descrição dois.', MARCADOR_DIVISOR,
      'A 1 - 2.', 'B 2 - 1.', 'C 1 - 1.', 'D 2 - 2.',
      'Questão 9', 'Outro enunciado?', 'A) Primeira', 'B) Segunda', 'Respostas:', '8 B 9 A',
    ], 8);
    expect(q).toMatchObject({ tipo: 'fechada', resposta: 'B' });
    expect(q.alternativas).toHaveLength(4);
    expect(q.enunciado).toContain('Descrição um.');
  });

  it('mantém um A isolado como texto e aceita as alternativas com pontuação como antes', () => {
    const { questoes } = ler([
      'Questão 1', 'A expressão começa com artigo.', 'Escreva sua justificativa.',
      'Questão 2', 'Assinale a correta.', 'A) Sim.', 'B) Não.', 'Respostas:', '2 A',
    ]);
    expect(questoes[0].tipo).toBe('discursiva');
    expect(questoes[0].enunciado).toContain('A expressão');
    expect(questoes[1].alternativas).toHaveLength(2);
  });
});
