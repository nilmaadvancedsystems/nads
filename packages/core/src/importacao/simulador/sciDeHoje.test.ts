// O simulador com a planilha que o nads gera hoje: sem a linha Total e com a coluna I vazia (28/12/2026). Dados fictícios.
import { describe, expect, it } from 'vitest';
import { lancamentosDoShaderParaOSci, planilhaDoSci, planoDoSci } from '../../sci';
import { GERADOR_NADS_SEM_TOTAL, SimuladorSci } from './sci';

describe('o simulador do SCI com a planilha de hoje', () => {
  it('importa todos os lançamentos da planilha do nads', () => {
    const base = { data: '2026-11-05', debito: '5', credito: '7', valor: 15000, historico: '1', complemento: 'Depósito', documento: '10', participanteD: '', participanteC: '' };
    const lsci = lancamentosDoShaderParaOSci([base, { ...base, valor: 2000, complemento: 'Outro' }], planoDoSci('90113'), '11.222.333/0001-81');
    const r = new SimuladorSci({ '583': { cnpj: '11.222.333/0001-81' } }).importar({
      empresa: '583', dataInicial: '2026-11-01', dataFinal: '2026-11-30', planilha: planilhaDoSci(lsci), gerador: GERADOR_NADS_SEM_TOTAL,
    });
    expect(r.recusados).toEqual([]);
    expect(r.importados.map(l => l.valor)).toEqual([15000, 2000]);
    expect(r.descartadas).toEqual([]);
  });
});
