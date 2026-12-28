// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Lancamentos } from './Lancamentos';

const h = vi.hoisted(() => ({ s: null as unknown }));
vi.mock('../../casca/sessao', () => ({ useSessao: () => h.s }));
vi.mock('../../partes/MenuDeConta', () => ({ MenuDeConta: () => null }));
vi.mock('../../../../../../comum/BotaoImportarNoAlterdata', () => ({ BotaoImportarNoAlterdata: () => null }));

const titulo = (id: number, liquidacao: string) => ({ id, sacado: 'CLIENTE ' + id, nossoNumero: '', nf: String(100 + id), valor: 10, mora: 0, desconto: 0, outros: 0, liquidacao, cobrado: null });
function texto(competencia: string, ...datas: string[]) {
  h.s = {
    d: { lancamentos: [], fechamento: [], fora: [], semCredito: datas.map((d, i) => titulo(i + 1, d)), descontados: new Map(), creditosSemTitulo: [], extrato: { banco: 'Banco', meses: ['2026-01'] } },
    contas: { resolvidas: { contas: { banco: '1', juros: '2', desconto: '3' }, detalhe: { banco: {}, juros: {}, desconto: {} } }, balancete: { contas: [] }, carregada: false, extratoChegou: true },
    empresa: { nome: 'EXEMPLO', codigo: 1 }, estado: { competencia },
  };
  return render(<Lancamentos />).container.textContent || '';
}

describe('o sem crédito do fim do último mês (28/12/2026)', () => {
  afterEach(cleanup);
  it('diz que pode ter sido creditado no começo do mês seguinte, e marca só esse', () => {
    const t = texto('2026-01', '15/01/2026', '25/01/2026');
    expect(t).toContain('podem ter sido creditados no começo do mês seguinte');
    expect(t).toContain('fazendo os dois meses juntos');
    expect(t).toContain('25/01/2026 *');
    expect(t).not.toContain('15/01/2026 *');
  });
  it('fora dos últimos 7 dias, ou no fim de um mês que não é o último, o texto de sempre', () => {
    for (const t of [texto('2026-01', '24/01/2026'), texto('2026-01,2026-02', '30/01/2026')]) {
      expect(t).toContain('O banco não creditou estes títulos');
      expect(t).not.toContain('mês seguinte');
    }
  });
});
