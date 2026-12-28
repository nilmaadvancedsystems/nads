// CNPJ com letras (desde 31/07/2026) no histórico do razão. Dados inventados.
import { describe, expect, it } from 'vitest';
import { clienteDoHistorico } from '../creditor/arquivos/sistema';
import { cruzar } from '../creditor/regras/cruzamento';
import { participanteDoHistorico } from './razao';

describe('CNPJ com letras entre a nota e o nome', () => {
  it('o participante vem depois dele, pontuado ou não', () => {
    expect(participanteDoHistorico('Venda conf. nota - 609-12ABC34501DE35-CLIENTE FICTICIO')).toBe('CLIENTE FICTICIO');
    expect(participanteDoHistorico('Venda - 609-12.ABC.345/01DE-35-CLIENTE FICTICIO')).toBe('CLIENTE FICTICIO');
    expect(participanteDoHistorico('Venda - 609-11222333/0001-81-CLIENTE FICTICIO')).toBe('CLIENTE FICTICIO');
  });
  it('no histórico do sistema do Creditor também', () => {
    expect(clienteDoHistorico('Recebimento DUP.001 -12ABC34501DE35 -CLIENTE FICTICIO')).toBe('CLIENTE FICTICIO');
  });
  it('no cruzamento do Creditor, o pedaço do CNPJ não é a nota', () => {
    const titulo = { id: 1, sacado: 'OUTRO SACADO', nossoNumero: '', nf: '34501', valor: 10, mora: 0, desconto: 0, outros: 0, liquidacao: '01/10/2026' } as unknown as Parameters<typeof cruzar>[0][number];
    const linha = (historico: string) => ({ linha: 2, nf: '', cliente: 'CLIENTE FICTICIO', contrapartida: '111', historico, valor: 10 });
    expect(cruzar([titulo], [linha('Recebimento 12ABC34501DE35')])[0].situacao).toBe('nao-encontrada');
    expect(cruzar([titulo], [linha('Recebimento DUP.034501/1')])[0].situacao).toBe('ok');
  });
});
