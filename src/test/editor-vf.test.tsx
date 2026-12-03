import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type Questao } from '../types';

const store = vi.hoisted(() => ({ atualizarQuestao: vi.fn() }));
vi.mock('../store/useStore', () => ({
  useStore: (selector: (state: unknown) => unknown) => selector({
    config: CONFIG_PADRAO,
    atualizarQuestao: store.atualizarQuestao,
  }),
}));
import { Editor } from '../ui/Editor';

afterEach(cleanup);

describe('Gabarito V/F', () => {
  it('mantém marcas parciais e grava apenas a sequência completa', () => {
    let atual: Questao | undefined;
    function Revisao() {
      const [questao, setQuestao] = useState<Questao>({
        id: 'vf-1', numero: 1, tipo: 'vf', area: '', assunto: '', instituicao: '',
        ano: null, dificuldade: '', enunciado: 'Julgue as duas afirmações abaixo.',
        alternativas: [{ letra: 'A', texto: 'Primeira afirmação.' }, { letra: 'B', texto: 'Segunda afirmação.' }],
        resposta: '', explicacao: '', avisos: [], areasCandidatas: [], casoCompartilhado: false,
      });
      atual = questao;
      store.atualizarQuestao.mockImplementation((_id: string, patch: Partial<Questao>) =>
        setQuestao((q) => ({ ...q, ...patch })));
      return <Editor questao={questao} />;
    }
    render(<Revisao />);
    const a = screen.getByRole('combobox', { name: 'Resposta do item A' });
    const b = screen.getByRole('combobox', { name: 'Resposta do item B' });
    fireEvent.change(a, { target: { value: 'V' } });
    expect(a).toHaveValue('V');
    expect(b).toHaveValue('');
    expect(atual?.resposta).toBe('');
    fireEvent.change(b, { target: { value: 'F' } });
    expect(atual?.resposta).toBe('V-F');
    fireEvent.change(a, { target: { value: '' } });
    expect(a).toHaveValue('');
    expect(b).toHaveValue('F');
    expect(atual?.resposta).toBe('');
    fireEvent.change(a, { target: { value: 'F' } });
    expect(atual?.resposta).toBe('F-F');
  });
});