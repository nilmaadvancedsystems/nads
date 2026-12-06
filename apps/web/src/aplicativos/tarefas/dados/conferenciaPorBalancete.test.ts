import { describe, expect, it } from 'vitest';
import { conferirMes, ehEtapaConferida, ETAPAS_CONFERIDAS } from './conferenciaPorBalancete';
import type { ContaDoBalancete, DadosDoBalancete } from './alterdataBalancete';

// o balancete do robô: débito negativo, crédito positivo, saldoAtual = devedor negativo / credor positivo.
const conta = (reduzida: number, classificador: string, descricao: string, tipo: number, saldoAtual: number, inverteSinal = 0): ContaDoBalancete =>
  ({ reduzida, classificador, descricao, tipo, nivel: classificador.split('.').length, inverteSinal, saldoAnterior: 0, debito: 0, credito: 0, saldoAtual });

const balancete = (contas: ContaDoBalancete[]): DadosDoBalancete =>
  ({ codigo: 292, empresa: 'Teste', competencia: '2026-09', geradoEm: '', origem: 'teste', contas, lancamentos: [] });

const dados = balancete([
  // ── Ativo: Clientes (1.1.2) ──
  conta(100, '1.1.2', 'CLIENTES', 0, -200),
  conta(101, '1.1.2.001', 'MERCADO BOM PRECO LTDA', 1, -500), // devedor: normal
  conta(102, '1.1.2.002', 'PADARIA DO JOAO', 1, 300), // credor: ERRADO
  // ── Ativo: Adiantamento a fornecedores (1.1.5) ──
  conta(110, '1.1.5', 'ADIANTAMENTO A FORNECEDORES', 0, -250),
  conta(111, '1.1.5.001', 'Adiantamento a Fornecedor ABC', 1, -400), // devedor: normal
  conta(112, '1.1.5.002', 'Adiantamento a Fornecedor XYZ', 1, 150), // credor: ERRADO
  // ── Passivo: Fornecedores (2.1.1) ──
  conta(200, '2.1.1', 'FORNECEDORES', 0, 550),
  conta(201, '2.1.1.001', 'DISTRIBUIDORA NORTE LTDA', 1, 800), // credor: normal
  conta(202, '2.1.1.002', 'GRAFICA CENTRAL ME', 1, -250), // devedor: ERRADO
  // ── Passivo: Adiantamento de clientes (2.1.5) ──
  conta(210, '2.1.5', 'ADIANTAMENTO DE CLIENTES', 0, 510),
  conta(211, '2.1.5.001', 'Adiantamento de Cliente DEF', 1, 600), // credor: normal
  conta(212, '2.1.5.002', 'Adiantamento de Cliente GHI', 1, -90), // devedor: ERRADO
  // ── Resultado: Receitas (3) ──
  conta(3, '3', 'RECEITAS', 0, 800),
  conta(300, '3.1', 'RECEITA BRUTA', 0, 1200),
  conta(301, '3.1.001', 'Venda de Mercadorias', 1, 1000), // receita credora: normal
  conta(302, '3.1.002', 'Venda Estornada Errada', 1, -200), // receita devedora: ERRADO
  conta(310, '3.9', '(-) DEDUCOES DA RECEITA', 0, -150),
  conta(311, '3.9.001', '(-) ICMS sobre Vendas', 1, -150, 1), // redutora (inverteSinal): devedora, mas NÃO é erro
  // ── Resultado: Despesas (4) ──
  conta(4, '4', 'DESPESAS', 0, -200),
  conta(400, '4.1', 'DESPESAS OPERACIONAIS', 0, -200),
  conta(401, '4.1.001', 'Aluguel', 1, -500), // despesa devedora: normal
  conta(402, '4.1.002', 'Despesa Credora Errada', 1, 300), // despesa credora: ERRADO
]);

describe('conferirMes', () => {
  it('cobre as 4 famílias de etapas', () => {
    expect([...ETAPAS_CONFERIDAS]).toEqual(['clientes', 'fornecedores', 'adiantamento-fornecedores', 'adiantamento-clientes', 'despesas']);
    expect(ehEtapaConferida('clientes')).toBe(true);
    expect(ehEtapaConferida('caixa')).toBe(false);
  });

  it('Clientes: só o cliente credor sai como fora do lugar', () => {
    const r = conferirMes(dados, 'clientes');
    expect(r.ok).toBe(false);
    expect(r.foraDoLugar).toEqual([{ reduzida: 102, descricao: 'PADARIA DO JOAO', saldo: 300, lado: 'credor' }]);
  });

  it('Fornecedores: só o fornecedor devedor sai', () => {
    const r = conferirMes(dados, 'fornecedores');
    expect(r.foraDoLugar).toEqual([{ reduzida: 202, descricao: 'GRAFICA CENTRAL ME', saldo: 250, lado: 'devedor' }]);
  });

  it('Adiantamento a fornecedores (Ativo): só o credor sai', () => {
    const r = conferirMes(dados, 'adiantamento-fornecedores');
    expect(r.foraDoLugar).toEqual([{ reduzida: 112, descricao: 'Adiantamento a Fornecedor XYZ', saldo: 150, lado: 'credor' }]);
  });

  it('Adiantamento de clientes (Passivo): só o devedor sai', () => {
    const r = conferirMes(dados, 'adiantamento-clientes');
    expect(r.foraDoLugar).toEqual([{ reduzida: 212, descricao: 'Adiantamento de Cliente GHI', saldo: 90, lado: 'devedor' }]);
  });

  it('Despesas e receitas: a despesa credora e a receita devedora saem; a redutora (-) com inverteSinal não', () => {
    const r = conferirMes(dados, 'despesas');
    const codigos = r.foraDoLugar.map(f => f.reduzida).sort((a, b) => a - b);
    expect(codigos).toEqual([302, 402]);
    expect(r.foraDoLugar.find(f => f.reduzida === 302)?.lado).toBe('devedor'); // receita devedora
    expect(r.foraDoLugar.find(f => f.reduzida === 402)?.lado).toBe('credor'); // despesa credora
    expect(r.foraDoLugar.some(f => f.reduzida === 311)).toBe(false); // redutora não é erro
  });

  it('balancete limpo: ok = true, lista vazia', () => {
    const limpo = balancete([
      conta(100, '1.1.2', 'CLIENTES', 0, -500),
      conta(101, '1.1.2.001', 'MERCADO BOM PRECO LTDA', 1, -500),
    ]);
    expect(conferirMes(limpo, 'clientes')).toEqual({ ok: true, foraDoLugar: [] });
  });
});
