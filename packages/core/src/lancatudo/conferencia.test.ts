// A Simples Conferência com o mês inteiro (17/12/2026, decisão do dono): conciliadas, sugeridas, sem conta, fora e no
// razão, cada uma marcada na coluna Situação; e um mês só com pendentes não sai só com o cabeçalho.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { planilhaDaConferencia, quantidadeNaConferencia } from './regras/exportacao';
import type { LinhaDoRegistro } from './tipos';

const linha = (x: Partial<LinhaDoRegistro> = {}): LinhaDoRegistro => ({
  chave: 'k', data: '2026-11-05', valor: -10500, historicoDoBanco: 'PAG BOLETO', historico: 'Pago Fornecedor Beta',
  codHistorico: '', documento: '', contaDoBanco: '11102', conta: '32016', nomeDaConta: 'Fornecedor Beta', origem: null,
  situacao: 'conciliada', ...x,
});

const ler = (linhas: LinhaDoRegistro[]) => {
  const wb = XLSX.read(planilhaDaConferencia(linhas, null), { type: 'array' });
  return XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets.Conferencia, { header: 1, defval: '' });
};

describe('a Simples Conferência traz o mês inteiro', () => {
  const mes = [
    linha({ chave: 'a', historico: 'Conciliada' }),
    linha({ chave: 'b', historico: 'Sugerida', situacao: 'sugerida', conta: '32020', nomeDaConta: 'Fornecedor Gama', origem: 'razao' }),
    linha({ chave: 'c', historico: 'Sem conta', valor: 20000, situacao: 'pendente', conta: null, nomeDaConta: '' }),
    linha({ chave: 'd', historico: 'Fora', situacao: 'ignorada', conta: null, nomeDaConta: '' }),
    linha({ chave: 'e', historico: 'No razão', situacao: 'no-razao', conta: '32030', nomeDaConta: 'Fornecedor Delta', origem: 'lancada' }),
  ];
  const rows = ler(mes);
  const de = (h: string) => rows.filter(r => r[1] === h);

  it('o cabeçalho com a Situação e duas linhas por lançamento', () => {
    expect(rows[0]).toEqual(['Data', 'Histórico', 'Débito', 'Crédito', 'Conta', 'Classificação', 'Nome da conta', 'Situação']);
    expect(rows).toHaveLength(1 + 5 * 2);
    expect(quantidadeNaConferencia(mes)).toBe(5);
  });

  it('a conciliada como antes: D contrapartida / C banco', () => {
    expect(de('Conciliada')).toEqual([
      ['05/11/2026', 'Conciliada', 105, '', 32016, '', 'Fornecedor Beta', 'Conciliada'],
      ['05/11/2026', 'Conciliada', '', 105, 11102, '', '', 'Conciliada'],
    ]);
  });

  it('a sugerida com a conta sugerida', () => {
    expect(de('Sugerida')[0].slice(2)).toEqual([105, '', 32020, '', 'Fornecedor Gama', 'Sugerida']);
  });

  it('a sem conta: o banco preenchido, a contrapartida em branco, o valor nos dois lados', () => {
    expect(de('Sem conta')).toEqual([
      ['05/11/2026', 'Sem conta', 200, '', 11102, '', '', 'Sem conta'],
      ['05/11/2026', 'Sem conta', '', 200, '', '', '', 'Sem conta'],
    ]);
  });

  it('Fora e No razão também, marcadas', () => {
    expect(de('Fora').map(r => r[7])).toEqual(['Fora', 'Fora']);
    expect(de('Fora')[0].slice(4, 7)).toEqual(['', '', '']);
    expect(de('No razão').map(r => r[7])).toEqual(['No razão', 'No razão']);
    expect(de('No razão')[0][4]).toBe(32030);
  });
});

describe('mês só com pendentes', () => {
  it('não sai só com o cabeçalho', () => {
    const mes = [
      linha({ chave: 'a', situacao: 'pendente', conta: null, nomeDaConta: '' }),
      // conta fora do plano: pendente com problema, a contrapartida em branco e o problema na Situação
      linha({ chave: 'b', situacao: 'pendente', conta: '99999', problema: 'A conta 99999 não existe no plano', partidas: [{ tipo: 'juros', conta: '41201', valor: 500 }] }),
    ];
    const rows = ler(mes);
    expect(rows).toHaveLength(1 + 2 * 2);
    expect(quantidadeNaConferencia(mes)).toBe(2);
    const b = rows.slice(3);
    expect(b.map(r => r[4])).toEqual(['', 11102]);
    expect(b.map(r => r[2] || r[3])).toEqual([105, 105]);
    expect(b[0][7]).toBe('Sem conta — A conta 99999 não existe no plano');
  });
});
