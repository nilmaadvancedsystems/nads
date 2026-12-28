import { describe, expect, it } from 'vitest';
import { dadosDaNovaTentativa } from './confirmacaoDaEntrega';
import { entregaDoDocumento } from './documentos';

const QUEM = { email: 'boy@exemplo.test', nome: 'Boy' };

describe('tentar de novo leva o que era da parada', () => {
  it('a tarefa, o vencimento, o código de pagamento, o avulso e o banco', () => {
    const e = entregaDoDocumento('a', {
      clienteNome: 'BANCO INVENTADO', avulso: true, banco: 'Banco Inventado', status: 'falha', itens: [],
      vencimento: '2026-12-21', codigoPagamento: { tipo: 'boleto', codigo: '123' }, temGuia: true, tarefaId: 't1', tarefaNumero: 7,
    });
    const n = dadosDaNovaTentativa(e, 'fechado', QUEM, 'agora');
    expect(n).toMatchObject({ tarefaId: 't1', tarefaNumero: 7, vencimento: '2026-12-21', codigoPagamento: { tipo: 'boleto', codigo: '123' }, avulso: true, banco: 'Banco Inventado' });
    // a foto da guia fica na parada antiga: a nova não diz que tem guia
    expect(n).not.toHaveProperty('temGuia');
  });
  it('sem tarefa, sem os campos dela', () => {
    const n = dadosDaNovaTentativa(entregaDoDocumento('b', { clienteNome: 'X', itens: [] }), '', QUEM, 'agora');
    expect(n).not.toHaveProperty('tarefaId');
    expect(n).not.toHaveProperty('tarefaNumero');
  });
});
