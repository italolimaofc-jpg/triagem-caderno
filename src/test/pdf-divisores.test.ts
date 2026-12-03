import { describe, expect, it } from 'vitest';
import { extrairLinhasGraficas } from '../core/pdf/readPdf';
import { calhaPorLinhaGrafica, construirLinhas } from '../core/pdf/buildLines';
import type { PaginaLida } from '../types';

const OPS = { constructPath: 91, stroke: 20, fill: 22, transform: 12, save: 10, restore: 11 };
const viewport = { width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };

describe('Divisores vetoriais de PDF', () => {
  it('extrai traços verticais e horizontais e converte para o topo da página', async () => {
    const linhas = await extrairLinhasGraficas({ getOperatorList: async () => ({
      fnArray: [91, 91],
      argsArray: [[20, [new Float32Array([0, 300, 100, 1, 300, 700])]],
        [20, [new Float32Array([0, 50, 600, 1, 550, 600])]]],
    }) }, viewport, OPS, 1);
    expect(linhas).toEqual([
      { orientacao: 'vertical', x1: 300, x2: 300, y1: 100, y2: 700, comprimento: 600, pagina: 1 },
      { orientacao: 'horizontal', x1: 50, x2: 550, y1: 200, y2: 200, comprimento: 500, pagina: 1 },
    ]);
  });

  it('falha gráfica não interrompe o processamento', async () => {
    expect(await extrairLinhasGraficas({ getOperatorList: async () => { throw new Error('PDF'); } }, viewport, OPS, 1)).toEqual([]);
  });

  it('prioriza o divisor físico e preserva a ordem esquerda antes da direita', () => {
    const pagina: PaginaLida = { numero: 1, largura: 600, altura: 800,
      itens: Array.from({ length: 10 }, (_, i) => ({ str: String(i), x: i < 5 ? 60 : 360,
        y: 100 + (i % 5) * 20, w: 80, h: 10, pagina: 1 })),
      linhasGraficas: [{ orientacao: 'vertical', x1: 310, x2: 310, y1: 80, y2: 720, comprimento: 640, pagina: 1 }],
    };
    expect(calhaPorLinhaGrafica(pagina)).toBe(310);
    expect(construirLinhas([pagina]).map(l => l.texto)).toEqual(['0','1','2','3','4','5','6','7','8','9']);
    expect(calhaPorLinhaGrafica({ ...pagina, linhasGraficas: [] })).toBeNull();
    expect(construirLinhas([{ ...pagina, linhasGraficas: [] }]).map(l => l.texto)).toEqual(['0','1','2','3','4','5','6','7','8','9']);
  });
});