// A mesma nota não entra em dois meses abertos (28/12/2026): a do relatório caiu no mês padrão e o mês certo foi aberto depois.
import { describe, expect, it } from 'vitest';
import { baseDoMes, juntarNoMes, type Lancamento } from '.';

const nota: Lancamento = {
  id: baseDoMes('2026-10') + 1, origem: 'NF', data: '2026-09-15', documento: '77', cnpj: '11222333000181', fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'x', valor: 500, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM',
};

describe('a nota que já está em outro mês aberto', () => {
  it('não entra de novo', () => {
    expect(juntarNoMes([], [{ ...nota, id: baseDoMes('2026-09') + 1 }], [], [nota])).toMatchObject({ lancamentos: [], entraram: [], repetidos: 1 });
  });
  it('a outra nota entra; sem número e sem CNPJ não dá para dizer que é a mesma', () => {
    const semIdentidade = { ...nota, documento: '', cnpj: '' };
    expect(juntarNoMes([], [{ ...nota, documento: '78' }], [], [nota]).entraram).toHaveLength(1);
    expect(juntarNoMes([], [semIdentidade], [], [semIdentidade]).entraram).toHaveLength(1);
  });
});
