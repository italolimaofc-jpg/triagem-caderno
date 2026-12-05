import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { montarQuestoes } from '../core/montar';
import { parseQuestoes } from '../core/parser/parseQuestoes';
import { linhasDeTexto } from '../core/pdf/buildLines';
import { calcularAvisos } from '../core/status';
import { PREFIXO_CASO } from '../core/regex';
import { useStore } from '../store/useStore';
import { Route } from '../routes/revisar';
import { CONFIG_PADRAO, type Questao } from '../types';

const exemplo = (): Questao => ({
  id: 'q1', numero: 1, tipo: 'fechada', area: 'Clínica Médica', assunto: '',
  instituicao: '', ano: null, dificuldade: '', enunciado: 'Escolha a conduta adequada para o paciente.',
  alternativas: ['A', 'B', 'C', 'D'].map((letra) => ({ letra, texto: `Conduta ${letra}.` })),
  resposta: 'B', explicacao: '', avisos: [], areasCandidatas: [], casoCompartilhado: false,
});

beforeEach(() => useStore.setState({ config: { ...CONFIG_PADRAO }, questoes: [] }));
afterEach(cleanup);

describe('Melhorias do pacote Claude', () => {
  it('sinaliza imagem no texto próprio e remove o aviso quando a referência sai', () => {
    const q = exemplo();
    expect(calcularAvisos({ ...q, enunciado: 'Observe a radiografia abaixo e escolha a conduta.' }, 4)).toContain('REF_IMAGEM');
    expect(calcularAvisos({ ...q, avisos: ['REF_IMAGEM'] }, 4)).not.toContain('REF_IMAGEM');
    expect(calcularAvisos({ ...q, enunciado: `${PREFIXO_CASO}\n\nObserve a figura abaixo.\n\nEscolha a conduta clínica.`, casoCompartilhado: true }, 4)).not.toContain('REF_IMAGEM');
  });

  it('reconhece proposições V/F seguidas de A–D como fechada sem perder texto', () => {
    const resultado = parseQuestoes(linhasDeTexto(`Questão 1\nJulgue as afirmações e escolha a sequência correta:\n( ) Primeira afirmação clínica.\n( ) Segunda afirmação clínica.\nA) V-V\nB) V-F\nC) F-V\nD) F-F\nGabarito: B`));
    expect(resultado.questoes[0]?.tipo).toBe('fechada');
    expect(resultado.questoes[0]?.alternativas).toHaveLength(4);
    expect(resultado.questoes[0]?.resposta).toBe('B');
    expect(resultado.questoes[0]?.enunciado).toContain('Primeira afirmação clínica.');
    expect(resultado.questoes[0]?.enunciado).toContain('Segunda afirmação clínica.');
    const vf = parseQuestoes(linhasDeTexto('Questão 1\nJulgue as afirmações clínicas:\n( ) Primeira afirmação.\n( ) Segunda afirmação.\nGabarito: V-F'));
    expect(vf.questoes[0]?.tipo).toBe('vf');
    expect(vf.questoes[0]?.resposta).toBe('V-F');
  });

  it('usa ano padrão apenas quando não há ano detectado', () => {
    const resultado = parseQuestoes(linhasDeTexto('Questão 1\nDescreva a conduta adequada ao caso clínico.\nQuestão 2 (USP - 2024)\nDescreva a conduta adequada ao caso clínico.'));
    const questoes = montarQuestoes(resultado.questoes, { ...CONFIG_PADRAO, anoPadrao: 2023 });
    expect(questoes.map((q) => q.ano)).toEqual([2023, 2024]);
  });

  it('respeita 4 ou 5 alternativas na importação, configuração e edições', () => {
    const q = exemplo();
    expect(calcularAvisos(q, 5)).toContain('ALTERNATIVAS_INCOMPLETAS');
    expect(calcularAvisos(q, 4)).not.toContain('ALTERNATIVAS_INCOMPLETAS');
    useStore.setState({ questoes: [q] });
    useStore.getState().setConfig({ alternativasEsperadas: 4 });
    useStore.getState().atualizarQuestoes(['q1'], { assunto: 'Cardiologia' });
    expect(useStore.getState().questoes[0]?.avisos).not.toContain('ALTERNATIVAS_INCOMPLETAS');
    useStore.getState().setConfig({ alternativasEsperadas: 5 });
    expect(useStore.getState().questoes[0]?.avisos).toContain('ALTERNATIVAS_INCOMPLETAS');
  });

  it('muda o tipo em lote somente nas selecionadas sem apagar respostas do mesmo tipo', () => {
    const q = exemplo();
    useStore.setState({ questoes: [q, { ...q, id: 'q2', numero: 2 }] });
    const Pagina = Route.options.component;
    if (!Pagina) throw new Error('Página de revisão ausente');
    render(<Pagina />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar questão 1' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Tipo de questão em lote' }), { target: { value: 'fechada' } });
    expect(screen.getByRole("button", { name: "Aplicar às selecionadas (0)" })).toBeDisabled();
    expect(useStore.getState().questoes[0]?.resposta).toBe('B');
    fireEvent.change(screen.getByRole('combobox', { name: 'Tipo de questão em lote' }), { target: { value: 'discursiva' } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar às selecionadas (1)" }));
    expect(useStore.getState().questoes[0]?.tipo).toBe('discursiva');
    expect(useStore.getState().questoes[0]?.alternativas).toEqual([]);
    expect(useStore.getState().questoes[0]?.resposta).toBe('');
    expect(useStore.getState().questoes[1]?.tipo).toBe('fechada');
    expect(useStore.getState().questoes[1]?.resposta).toBe('B');
  });
});