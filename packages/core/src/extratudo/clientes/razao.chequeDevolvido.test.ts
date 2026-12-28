// 28/12/2026: o cheque devolvido (débito que cita nota já recebida) sumia da relação. Dados inventados.
import { describe, expect, it } from 'vitest';
import type { RazaoDaConta } from '../../tarefas/regras/razao';
import { conferirRazaoDoCliente, razaoDaMarca } from './index';

const l = (data: string, valor: number, historico: string) => ({ data, valor, saldo: 0, historico, contrapartida: '10501', nomeContrapartida: 'Banco' });
const venda = l('2026-01-05', -900, 'Venda a prazo - 501-11222333000144-LOJA TESTE');
const recebido = l('2026-01-10', 900, 'Recebimento de clientes 501');
const conferir = (...ls: ReturnType<typeof l>[]) => conferirRazaoDoCliente({ saldoInicial: 0, lancamentos: ls } as unknown as RazaoDaConta, '2026-01');

describe('o recebimento desfeito', () => {
  it.each(['Cheque devolvido ref. recebimento NF 501', 'Estorno de recebimento de clientes 501', 'Estorno ref. nota fiscal nº 501', 'Cheque sem fundos NF 501'])('"%s" reabre a nota', h => {
    const r = conferir(venda, recebido, l('2026-01-15', -900, h));
    expect(r.saldo).toBe(900);
    expect(r.emAberto.map(n => [n.nf, n.recebido, n.aberto, n.pagos])).toEqual([['501', 0, 900, []]]);
    expect(razaoDaMarca('r.xls', r).itens.map(i => [i.nf, i.valor, i.status])).toEqual([['501', 900, 'aberto']]);
  });
  it.each(['Juros sobre cheque devolvido NF 501', 'Ajuste ref. NF 501', 'Cheque devolvido'])('"%s" não reabre nota', h => {
    const r = conferir(venda, recebido, l('2026-01-15', -900, h));
    expect([r.saldo, r.emAberto]).toEqual([900, []]);
  });
});
