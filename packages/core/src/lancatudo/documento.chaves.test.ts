// F2 (17/12/2026): as chaves das linhas exportadas têm de voltar do banco (documentoDoMes → mesDoDocumento); sem elas a
// próxima exportação não sabe o que já foi e manda o mês inteiro de novo ao Alterdata.
import { describe, expect, it } from 'vitest';
import { documentoDoMes, linhasJaExportadas, mesDoDocumento, mesVazio, registrarExportacao } from './index';

describe('F2: as chaves da exportação na ida e volta do banco', () => {
  it('voltam do banco e contam como já exportadas', () => {
    const m = registrarExportacao(mesVazio('2026-12'), { em: '2026-12-17T10:00:00Z', por: 'Ana', banco: 'sicoob', quantidade: 2, destino: 'arquivo', chaves: ['k1', 'k2'] });
    const lido = mesDoDocumento(documentoDoMes(m), '2026-12');
    expect(lido.exportacoes[0].chaves).toEqual(['k1', 'k2']);
    expect([...linhasJaExportadas(lido, 'sicoob', 'alterdata')].sort()).toEqual(['k1', 'k2']);
  });

  it('a exportação antiga (sem chaves) continua sem o campo; lixo no lugar das chaves é descartado', () => {
    const lido = mesDoDocumento({ exportacoes: [
      { em: 'x', por: 'Ana', banco: 'sicoob', quantidade: 1, destino: 'arquivo' },
      { em: 'y', por: 'Ana', banco: 'sicoob', quantidade: 1, destino: 'sci', chaves: ['k3', 7, '', null] },
    ] }, '2026-12');
    expect('chaves' in lido.exportacoes[0]).toBe(false);
    expect(lido.exportacoes[1].chaves).toEqual(['k3']);
  });
});
