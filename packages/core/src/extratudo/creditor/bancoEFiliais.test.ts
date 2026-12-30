// As filiais de nome igual e a conta banco pelo relatório (30/12/2026). Dados inventados.
import { describe, expect, it } from 'vitest';
import {
  aprender, confirmarContas, configComCadastro, configDoRelatorio, creditosDeLiquidacao, cruzarPeloBalancete, decisoesAprendidas, escolherConta,
  gerarLancamentos, juntarRelatorios, pendentes, resolverContas, SEM_BALANCETE, CONFIG_VAZIA, CONTAS_PADRAO, type RelatorioBanco, type Titulo,
} from '.';

const titulo = (id: number, sacado: string): Titulo => ({ id, sacado, nossoNumero: '', nf: String(500 + id), valor: 100, mora: 0, desconto: 0, outros: 0, liquidacao: '05/01/2026', cobrado: 100 });

describe('o cliente com filiais de nome igual', () => {
  const clientes = [{ codigo: '2', nome: 'LOJA FICTICIA LTDA' }, { codigo: '3', nome: 'LOJA FICTICIA LTDA' }];
  it('a filial do mês anterior não responde sozinha: a NF continua pendente e nada é lançado', () => {
    const t1 = titulo(1, 'LOJA FICTICIA LTDA');
    const a = aprender({}, [t1], cruzarPeloBalancete([t1], clientes, {}), { 1: { tipo: 'manual', contrapartida: '3', historico: '' } }, new Date(0));
    const t2 = titulo(2, 'LOJA FICTICIA LTDA');
    const cs = cruzarPeloBalancete([t2], clientes, a);
    const d = decisoesAprendidas([t2], cs, a, {});
    expect(cs[0].nota).toContain('Da última vez: 3');
    expect(pendentes(cs, d)).toHaveLength(1);
    expect(gerarLancamentos([t2], cs, d, CONTAS_PADRAO)).toEqual([]);
    expect(pendentes(cs, { ...d, 2: { tipo: 'manual', contrapartida: '2', historico: '' } })).toEqual([]);
  });
});

describe('o crédito de liquidação no extrato do Bradesco', () => {
  it('reconhece a "LIQUIDACAO DE COBRANCA", e não a tarifa, o estorno nem o que saiu', () => {
    const l = (historico: string, valor = 35000) => ({ data: '2026-01-05', valor, historico });
    const lidos = creditosDeLiquidacao([
      l('LIQUIDACAO DE COBRANCA'), l('Liquidação Cobrança 123'), l('CRED LIQ COBRANCA'),
      l('TARIFA LIQUIDACAO DE COBRANCA'), l('ESTORNO LIQUIDACAO DE COBRANCA'), l('LIQUIDACAO DE CONTRATO'), l('LIQUIDACAO DE COBRANCA', -100),
    ]);
    expect(lidos.map(c => c.historico)).toEqual(['LIQUIDACAO DE COBRANCA', 'Liquidação Cobrança 123', 'CRED LIQ COBRANCA']);
  });
});

describe('a conta banco pelo relatório', () => {
  const bancos = [{ id: 's', marca: 'sicoob', nome: 'Sicoob', contaContabil: '111' }, { id: 'b', marca: 'bradesco', nome: 'Bradesco', contaContabil: '222' }];
  const cadastro = { nome: 'EXEMPLO', codigo: 1, bancos, contasPadrao: null, historico: [] };
  const semEscolha = configComCadastro(cadastro, CONFIG_VAZIA);
  it('sem conta escolhida: a do banco do relatório; sem formato, a de antes', () => {
    expect(configDoRelatorio(semEscolha, bancos, 'carteira-de-cobranca').contas.banco).toBe('222');
    expect(configDoRelatorio(semEscolha, bancos, 'titulos-por-periodo').contas.banco).toBe('111');
    expect(configDoRelatorio(semEscolha, bancos, undefined).contas.banco).toBe('111');
    expect(configDoRelatorio(semEscolha, bancos.slice(0, 1), 'carteira-de-cobranca').contas.banco).toBe('111');
    expect(configDoRelatorio(CONFIG_VAZIA, bancos.slice(1), 'carteira-de-cobranca').contas.banco).toBe('222');
  });
  it('a conta salva vale mais, no cadastro ou no que o Creditor já tinha', () => {
    const salva = { contas: { banco: '999' }, nomes: {} };
    for (const c of [configComCadastro({ ...cadastro, contasPadrao: salva }, CONFIG_VAZIA), configComCadastro(cadastro, salva)]) {
      expect(configDoRelatorio(c, bancos, 'carteira-de-cobranca').contas.banco).toBe('999');
    }
  });
  it('baixar o arquivo ou trocar outra conta não grava a do banco do mês como padrão; escolher grava', () => {
    const c = configDoRelatorio(semEscolha, bancos, 'carteira-de-cobranca');
    const plano = { origem: 'cadastro' as const, contas: [{ codigo: '222', nome: 'BANCO B' }, { codigo: '97304', nome: 'JUROS RECEBIDOS' }] };
    const gravada = confirmarContas(c, resolverContas(plano, c));
    expect(gravada.contas).toEqual({ juros: '97304' });
    expect(gravada.nomes).toEqual({ juros: 'JUROS RECEBIDOS' });
    expect(escolherConta(c, 'juros', '5', SEM_BALANCETE)).toEqual({ contas: { juros: '5' }, nomes: {} });
    expect(escolherConta(c, 'banco', '222', plano)).toEqual({ contas: { banco: '222' }, nomes: { banco: 'BANCO B' } });
  });
  it('os relatórios juntos guardam o formato só quando é o mesmo em todos', () => {
    const vazios = { valor: null, mora: null, desconto: null, outros: null, cobrado: null };
    const rel = (formato?: RelatorioBanco['formato']): RelatorioBanco => ({ grupos: [], totalGeral: vazios, ignorados: 0, avisos: [], formato });
    expect(juntarRelatorios([rel('carteira-de-cobranca'), rel('carteira-de-cobranca')]).formato).toBe('carteira-de-cobranca');
    expect(juntarRelatorios([rel('carteira-de-cobranca'), rel('titulos-por-periodo')]).formato).toBeUndefined();
    expect(juntarRelatorios([rel('carteira-de-cobranca'), rel()]).formato).toBeUndefined();
  });
});
