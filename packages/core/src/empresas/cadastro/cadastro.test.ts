import { describe, expect, it, vi } from 'vitest';
import {
  chaveDoBanco, excluirSugestoes,
  avisoDaConta, bancosDoCadastroNa, buscarNoPlano, cadastroDoDocumento, cadastroVazio, compararPlanos, confirmarPontoDePartida,
  camposNulosQueORegraRecusa, comContasPadrao, foraDoBalancete, criarRepoCadastro, criarRepoCadastroMemoria, gravacaoDoCadastro, portaCadastroMemoria, definirBandeiraDoCartao, definirContaDaBandeira, definirContaDeVendas, definirContasDoCartao, definirMaquininha, definirCartao, definirContaPadrao, definirContato, definirDocumento, confirmarBancos, sugerirContaChequeEspecial, sugerirContaContabil, definirNotaDeHonorario, definirNoSci, definirSciDesde, definirDadosManuais, definirLembreteDeVencimento, definirPagamentoDoProLabore, definirPrestaServico, definirInativa, empresaInativa, definirRegime, regimeDoCadastro, definirSocios, documentoDoCadastro, encerrarConta, excluirConta, lerPlanoDeContas,
  bancosDoEntregasDoDocumento, bancosDoEntregasPorCodigo, contatosDoEntregasPorCodigo, contasDoEntregas, juntarComEntregas, sugestoesDoEntregas,
  lerPlanilhaDoPlano, linhasDoTexto, registrarPlano, planoDoBalancete, planoDoDocumento, pontoDePartida, primeiroBancoDoCadastro, reabrirConta, salvarConta, textoDoArquivo,
  type PlanoDeContas,
} from '.';
import { cadastrarEmpresa } from './regras';
import { linhasDoPlano } from '../../lancatudo/regras/plano';

const AGORA = new Date('2026-09-30T12:00:00Z');
const vazio = () => cadastroVazio('FITO', 292);

describe('ponto de partida', () => {
  it('traz a lista provisória e os bancos adicionados no Extrator, sem a linha genérica', () => {
    const p = pontoDePartida(292, [{ id: 'itau-0412-9988', nome: 'Itaú', marca: 'itau', agencia: '0412', conta: '9988', desde: '2026-08' }]);
    expect(p.map(b => b.id)).toEqual(['sicoob', 'itau-0412-9988']);
    expect(p[1]).toMatchObject({ agencia: '0412', desde: '2026-08' });
    expect(pontoDePartida(null)).toEqual([]);
  });

  it('sem cadastro, o Extrator continua com a lista de antes', () => {
    expect(bancosDoCadastroNa(null, 292, '2026-08').map(b => b.id)).toEqual(['sicoob']);
    expect(bancosDoCadastroNa(vazio(), 292, '2026-08').map(b => b.id)).toEqual(['sicoob']);
    expect(primeiroBancoDoCadastro(null, 292)).toBe('sicoob');
  });
});

describe('contas bancárias', () => {
  const partida = pontoDePartida(292);

  it('inclui a conta começando pelo ponto de partida e registra no histórico', () => {
    const r = salvarConta(vazio(), null, { marca: 'itau', agencia: '0412', conta: '99887-7', contaContabil: '10504', desde: '2026-09' }, partida, 'Vitor', AGORA);
    expect(r.erro).toBeNull();
    expect(r.cadastro.bancos?.map(b => b.id)).toEqual(['sicoob', 'itau-0412-998877']);
    expect(r.cadastro.historico[0]).toMatchObject({ por: 'Vitor', acao: 'Incluiu conta' });
  });

  it('não aceita conta repetida', () => {
    const um = salvarConta(vazio(), null, { marca: 'itau', agencia: '0412', conta: '1' }, partida, 'V', AGORA).cadastro;
    expect(salvarConta(um, null, { marca: 'itau', agencia: '0412', conta: '1' }, partida, 'V', AGORA).erro).toMatch(/já está/);
  });

  it('ao editar, o id não muda (os arquivos do Extrator continuam na conta)', () => {
    const r = salvarConta(vazio(), 'sicoob', { marca: 'sicoob', agencia: '3001', conta: '555' }, partida, 'V', AGORA);
    expect(r.erro).toBeNull();
    expect(r.cadastro.bancos?.[0]).toMatchObject({ id: 'sicoob', agencia: '3001', conta: '555' });
  });

  it('a agência e a conta são opcionais; no formulário, a conta contábil é obrigatória (16/11/2026)', () => {
    const r = salvarConta(vazio(), 'sicoob', { marca: 'sicoob', agencia: '', conta: '', contaContabil: '10502' }, partida, 'V', AGORA);
    expect(r.erro).toBeNull();
    expect(r.cadastro.bancos?.[0]).toMatchObject({ id: 'sicoob', contaContabil: '10502' });
    expect(r.cadastro.bancos?.[0].agencia).toBeUndefined();
    // só a agência, ou nem agência nem conta: grava
    expect(salvarConta(vazio(), 'sicoob', { marca: 'sicoob', agencia: '3001', conta: '' }, partida, 'V', AGORA).erro).toBeNull();
    const caixa = salvarConta(vazio(), null, { marca: 'caixa', agencia: '', conta: '', contaContabil: '10.503' }, partida, 'V', AGORA, { exigeContaContabil: true });
    expect(caixa.erro).toBeNull();
    expect(caixa.cadastro.bancos?.find(b => b.marca === 'caixa')).toMatchObject({ id: 'caixa-10503', contaContabil: '10.503' });
    // a segunda conta do mesmo banco sem número, com outra conta contábil, entra; com a mesma, é repetida
    expect(salvarConta(caixa.cadastro, null, { marca: 'caixa', agencia: '', conta: '', contaContabil: '10504' }, partida, 'V', AGORA, { exigeContaContabil: true }).erro).toBeNull();
    expect(salvarConta(caixa.cadastro, null, { marca: 'caixa', agencia: '', conta: '', contaContabil: '10503' }, partida, 'V', AGORA, { exigeContaContabil: true }).erro).toMatch(/já está/);
    // no formulário, sem a conta contábil não grava
    expect(salvarConta(vazio(), null, { marca: 'itau', agencia: '0412', conta: '1' }, partida, 'V', AGORA, { exigeContaContabil: true }).erro).toBe('Informe a conta contábil.');
  });

  it('encerrada, some das competências seguintes; reaberta, volta', () => {
    const c = salvarConta(vazio(), null, { marca: 'itau', agencia: '1', conta: '2', desde: '2026-01' }, partida, 'V', AGORA).cadastro;
    const enc = encerrarConta(c, 'itau-1-2', '2026-06', partida, 'V', AGORA).cadastro;
    expect(bancosDoCadastroNa(enc, 292, '2026-06').map(b => b.id)).toContain('itau-1-2');
    expect(bancosDoCadastroNa(enc, 292, '2026-07').map(b => b.id)).not.toContain('itau-1-2');
    expect(bancosDoCadastroNa(enc, 292, '2025-12').map(b => b.id)).not.toContain('itau-1-2');
    expect(encerrarConta(c, 'itau-1-2', '2025-10', partida, 'V', AGORA).erro).toMatch(/começou depois/);
    const re = reabrirConta(enc, 'itau-1-2', partida, 'V', AGORA).cadastro;
    expect(bancosDoCadastroNa(re, 292, '2027-01').map(b => b.id)).toContain('itau-1-2');
  });

  it('cadastro sem conta nenhuma na competência = a linha genérica', () => {
    const c = excluirConta(confirmarPontoDePartida(vazio(), partida, 'V', AGORA), 'sicoob', partida, 'V', AGORA).cadastro;
    expect(c.bancos).toEqual([]);
    expect(bancosDoCadastroNa(c, 292, '2026-08').map(b => b.id)).toEqual(['banco']);
  });
});

describe('confirmar os bancos na Importação (21/10/2026)', () => {
  const partida = [{ id: 'sicoob', marca: 'sicoob', nome: 'Sicoob', agencia: '3144-5' }, { id: 'nubank', marca: 'nubank', nome: 'Nubank' }];
  const plano = { origem: 'arquivo' as const, importadoEm: '', contas: [
    { codigo: '10501', nome: 'Banco Sicoob', ordem: 1 }, { codigo: '10504', nome: 'Banco Nubank', ordem: 2 },
    { codigo: '10505', nome: 'Nubank Aplicação', ordem: 3 }, { codigo: '10101', nome: 'Caixa Geral', ordem: 4 }, { codigo: '105', nome: 'Bancos', ordem: 0, sintetica: true },
  ] };
  const L = (id: string | null, marca: string, contaContabil: string, marcado = true, agencia = '', conta = '') => ({ id, marca, agencia, conta, contaContabil, marcado });
  it('grava só os marcados, cada um com a conta contábil, e guarda o id do ponto de partida', () => {
    const r = confirmarBancos(vazio(), [L('sicoob', 'sicoob', '10501', true, '3144-5', '24.046-0'), L('nubank', 'nubank', '10504', false)], partida, plano, 'Vitor', AGORA);
    expect(r.erro).toBeNull();
    expect(r.cadastro.bancos).toEqual([{ id: 'sicoob', marca: 'sicoob', nome: 'Sicoob', agencia: '3144-5', conta: '24.046-0', contaContabil: '10501' }]);
    expect(r.cadastro.historico[0].acao).toBe('Confirmou os bancos');
  });
  it('sem conta contábil, fora do plano, sintética ou nada marcado: não grava; o banco novo sem agência entra', () => {
    expect(confirmarBancos(vazio(), [L('nubank', 'nubank', '')], partida, plano, 'Vitor', AGORA).erro).toBe('Nubank: informe a conta contábil.');
    expect(confirmarBancos(vazio(), [L('nubank', 'nubank', '99999')], partida, plano, 'Vitor', AGORA).erro).toBe('Nubank: A conta 99999 não está no plano de contas.');
    expect(confirmarBancos(vazio(), [L('nubank', 'nubank', '105')], partida, plano, 'Vitor', AGORA).erro).toBe('Nubank: A conta 105 é sintética (não recebe lançamento).');
    // o banco novo sem agência e conta entra, com a conta contábil (16/11/2026)
    expect(confirmarBancos(vazio(), [L(null, 'itau', '10501')], partida, plano, 'Vitor', AGORA).cadastro.bancos?.[0]).toMatchObject({ id: 'itau-10501', contaContabil: '10501' });
    expect(confirmarBancos(vazio(), [L('nubank', 'nubank', '10504', false)], partida, plano, 'Vitor', AGORA).erro).toBe('Marque os bancos que a empresa tem.');
    // o banco novo, com agência e conta, entra com o id da conta
    expect(confirmarBancos(vazio(), [L(null, 'itau', '10501', true, '0412', '99887-7')], partida, null, 'Vitor', AGORA).cadastro.bancos?.[0].id).toBe('itau-0412-998877');
  });
  it('com o plano do balancete, o banco sem saldo no mês (fora dele) não trava: aviso leve (30/10/2026)', () => {
    const doBalancete = { ...plano, origem: 'balancete' as const };
    const r = confirmarBancos(vazio(), [L('nubank', 'nubank', '10599')], partida, doBalancete, 'Vitor', AGORA);
    expect(r.erro).toBeNull();
    expect(r.cadastro.bancos?.[0].contaContabil).toBe('10599');
    expect(avisoDaConta('10599', doBalancete)).toMatch(/sem saldo neste balancete/);
    expect(foraDoBalancete('10599', doBalancete)).toBe(true);
    expect(foraDoBalancete('10599', plano)).toBe(false);
    // a sintética continua travando, mesmo no plano do balancete
    expect(confirmarBancos(vazio(), [L('nubank', 'nubank', '105')], partida, doBalancete, 'Vitor', AGORA).erro).toBe('Nubank: A conta 105 é sintética (não recebe lançamento).');
  });
  it('a conta contábil sugerida pelo nome no plano: só quando bate uma', () => {
    expect([sugerirContaContabil(plano, 'nubank'), sugerirContaContabil(plano, 'sicoob'), sugerirContaContabil(plano, 'caixa'), sugerirContaContabil(null, 'nubank')]).toEqual(['10504', '10501', '', '']);
  });
  it('a conta do cheque especial pelo nome no plano: só com certeza (07/12/2026)', () => {
    const p = (...c: [string, string][]) => c.map(([codigo, nome]) => ({ codigo, nome }));
    const varios = p(['20101', 'Cheque Especial - Caixa'], ['20102', 'CH. ESPECIAL SICOOB'], ['30201', 'Juros Cheque Especial Caixa'], ['101', 'Caixa']);
    expect(sugerirContaChequeEspecial(varios, { marca: 'caixa' })).toBe('20101');
    expect(sugerirContaChequeEspecial(varios, { marca: 'sicoob' })).toBe('20102');
    expect(sugerirContaChequeEspecial(varios, { marca: 'itau' })).toBe('');
    // a única do plano, sem nome de banco, serve; a de outro banco, não
    expect(sugerirContaChequeEspecial(p(['20100', 'Cheque Especial']), { marca: 'itau' })).toBe('20100');
    expect(sugerirContaChequeEspecial(p(['20102', 'Cheque Especial Sicoob']), { marca: 'itau' })).toBe('');
    // duas contas do mesmo banco na empresa: só a que traz o número
    expect(sugerirContaChequeEspecial(varios, { marca: 'caixa', conta: '1234-5' }, true)).toBe('');
    expect(sugerirContaChequeEspecial(p(['1', 'Cheque especial Caixa 1234-5'], ['2', 'Cheque especial Caixa 9876-5']), { marca: 'caixa', conta: '1234-5' }, true)).toBe('1');
  });
});

describe('o CNPJ/CPF da empresa (20/10/2026)', () => {
  it('grava só os números, confere os dígitos, fica no histórico e volta do banco (CNPJ ou CPF)', () => {
    const c = definirDocumento(vazio(), '11.222.333/0001-81', 'Savio', AGORA);
    if ('erro' in c) throw new Error(c.erro);
    expect([c.cnpj, c.historico[0].acao, c.historico[0].detalhe]).toEqual(['11222333000181', 'Identificação', 'CNPJ 11.222.333/0001-81']);
    expect(definirDocumento(c, '11222333000181', 'Savio', AGORA)).toBe(c);
    expect(definirDocumento(vazio(), '11222333000182', 'Savio', AGORA)).toEqual({ erro: 'CNPJ inválido: confira os números.' });
    expect(definirDocumento(vazio(), '123', 'Savio', AGORA)).toEqual({ erro: 'Digite os 14 caracteres do CNPJ ou os 11 números do CPF.' });
    const cpf = definirDocumento(vazio(), '529.982.247-25', 'Savio', AGORA);
    if ('erro' in cpf) throw new Error(cpf.erro);
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(cpf)).cnpj).toBe('52998224725');
    const sem = definirDocumento(cpf, '', 'Savio', AGORA);
    expect('erro' in sem ? sem.erro : [sem.cnpj, sem.historico[0].detalhe]).toEqual([undefined, 'Sem CNPJ/CPF']);
  });
});

describe('documento do banco', () => {
  it('ida e volta, e "nunca cadastrado" continua null', () => {
    expect(documentoDoCadastro(vazio())).not.toHaveProperty('bancos');
    const c = salvarConta(vazio(), null, { marca: 'itau', agencia: '1', conta: '2', tipo: 'aplicacao' }, [], 'V', AGORA).cadastro;
    const volta = cadastroDoDocumento('FITO', 292, documentoDoCadastro(c));
    expect(volta.bancos).toEqual(c.bancos);
    expect(cadastroDoDocumento('FITO', 292, { bancos: [{ id: '' }, { id: 'x', tipo: 'nada' }] }).bancos).toEqual([{ id: 'x', marca: 'x', nome: 'x' }]);
  });
});

const PLANO: PlanoDeContas = {
  origem: 'arquivo', importadoEm: '', contas: [
    { codigo: '1', nome: 'ATIVO', sintetica: true, ordem: 0 },
    { codigo: '10503', nome: 'SICOOB', ordem: 1 },
    { codigo: '97304', nome: 'JUROS RECEBIDOS', classificacao: '3.2.1.01.004', ordem: 2 },
  ],
};

describe('contas padrão', () => {
  it('guarda o código e o nome do plano; vazio volta ao padrão', () => {
    const c = definirContaPadrao(vazio(), 'juros', '97304', PLANO, 'V', AGORA);
    expect(c.contasPadrao).toEqual({ contas: { juros: '97304' }, nomes: { juros: 'JUROS RECEBIDOS' } });
    const d = definirContaPadrao(c, 'juros', '', PLANO, 'V', AGORA);
    expect(d.contasPadrao).toEqual({ contas: {}, nomes: {} });
    expect(definirContaPadrao(d, 'histJuros', '59648', PLANO, 'V', AGORA).contasPadrao?.contas.histJuros).toBe('59648');
  });

  it('a conta do razão informada na etapa fica gravada e a tela Contas padrão não apaga (19/11/2026)', () => {
    const c = definirContaPadrao(vazio(), 'razao-caixa', '10101', null, 'V', AGORA);
    expect(c.contasPadrao?.contas['razao-caixa']).toBe('10101');
    expect(c.historico[0].detalhe).toBe('Conta do razão do Caixa: 10101');
    const lido = cadastroDoDocumento('FITO', 309, documentoDoCadastro(c));
    expect(lido.contasPadrao?.contas['razao-caixa']).toBe('10101');
    const depois = comContasPadrao(lido, { contas: { juros: '97304' }, nomes: {} }, 'V', AGORA);
    expect(depois.contasPadrao?.contas).toMatchObject({ juros: '97304', 'razao-caixa': '10101' });
  });

  it('avisa conta fora do plano, sintética ou com nome novo', () => {
    expect(avisoDaConta('999', PLANO)).toMatch(/não está/);
    expect(avisoDaConta('1', PLANO)).toMatch(/sintética/);
    expect(avisoDaConta('97304', PLANO, 'JUROS ATIVOS')).toMatch(/Mudou de nome/);
    expect(avisoDaConta('97304', PLANO, 'Juros recebidos')).toBeNull();
    expect(avisoDaConta('97304', null)).toBeNull();
  });
});

describe('plano de contas', () => {
  it('lê o layout do Alterdata ("NOME [código]", recuo = nível)', () => {
    const rows = [
      ['', '', 'Balancete', ''],
      ['', '', 'ATIVO [1]', ''],
      ['', '', '      CIRCULANTE [100]', ''],
      ['', '', '            SICOOB [10503]', ''],
      ['', '', 'RECEITAS [3]', ''],
      ['', '', '      JUROS RECEBIDOS [97304]', ''],
    ];
    const r = lerPlanoDeContas(rows);
    expect(r.formato).toBe('alterdata');
    expect(r.contas.map(c => [c.codigo, c.grupo, !!c.sintetica])).toEqual([
      ['1', 'Ativo', true], ['100', 'Ativo', true], ['10503', 'Ativo', false], ['3', 'Receita', true], ['97304', 'Receita', false],
    ]);
  });

  it('sem classificação, guarda o nível do recuo (17/12/2026)', () => {
    const rows = [
      ['ATIVO [1]'], ['      CIRCULANTE [2]'], ['            CAIXA [3]'], ['                  Caixa geral [4]'],
      ['            BANCOS [5]'], ['                  Banco X [6]'], ['PASSIVO [7]'], ['      Fornecedor [8]'],
    ];
    const r = lerPlanoDeContas(rows);
    expect(r.contas.map(c => [c.codigo, c.nivel])).toEqual([['1', 1], ['2', 2], ['3', 3], ['4', 4], ['5', 3], ['6', 4], ['7', 1], ['8', 2]]);
  });

  it('PC-5 (17/12/2026): o nível volta na leitura do banco e a árvore usa', () => {
    const rows = [['ATIVO [1]'], ['      Caixa [2]'], ['      Banco [3]'], ['PASSIVO [4]'], ['      Fornecedor [5]']];
    const gravado = { contas: lerPlanoDeContas(rows).contas.map(c => ({ ...c })) };
    const lido = planoDoDocumento(gravado)!;
    expect(lido.contas.map(c => c.nivel)).toEqual([1, 2, 2, 1, 2]);
    expect(linhasDoPlano(lido.contas).filter(l => l.nivel === 1).map(l => l.codigo)).toEqual(['1', '4']);
    // o nível que não é inteiro ≥ 1 não entra
    const ruim = planoDoDocumento({ contas: [{ codigo: '1', nome: 'A', nivel: 0 }, { codigo: '2', nome: 'B', nivel: 1.5 }, { codigo: '3', nome: 'C', nivel: '2' }] })!;
    expect(ruim.contas.map(c => c.nivel)).toEqual([undefined, undefined, undefined]);
  });

  it('lê uma tabela com cabeçalho (classificação diz quem é sintética)', () => {
    const rows = [
      ['Plano de contas'],
      ['Classificação', 'Reduzido', 'Descrição'],
      ['1', '1', 'ATIVO'],
      ['1.1', '100', 'CIRCULANTE'],
      ['1.1.01', '10503', 'SICOOB'],
      ['3', '3', 'RECEITAS'],
      ['3.1', '97304', 'JUROS RECEBIDOS'],
    ];
    const r = lerPlanoDeContas(rows);
    expect(r.formato).toBe('tabela');
    expect(r.contas.find(c => c.codigo === '10503')).toMatchObject({ classificacao: '1.1.01', grupo: 'Ativo' });
    expect(r.contas.filter(c => c.sintetica).map(c => c.codigo)).toEqual(['1', '100', '3']);
  });

  it('planilha sem contas dá erro', () => {
    expect(lerPlanoDeContas([['nada'], ['aqui']]).erro).toMatch(/Não achei/);
  });

  it('monta do balancete da Conferência (ou da impressão digital dele)', () => {
    expect(planoDoBalancete({ contas: [{ codigo: '2', nome: 'B', grupo: 'Outros', ordem: 1 }, { codigo: '1', nome: 'A', grupo: 'Ativo', ordem: 0 }] }))
      .toEqual([{ codigo: '1', nome: 'A', grupo: 'Ativo', ordem: 0 }, { codigo: '2', nome: 'B', ordem: 1 }]);
    expect(planoDoBalancete({ contas: [], balanceteAssinatura: { '10503': 'Sicoob' } })).toEqual([{ codigo: '10503', nome: 'SICOOB', ordem: 0 }]);
    expect(planoDoBalancete(null)).toEqual([]);
  });

  it('busca por código, classificação e nome', () => {
    expect(buscarNoPlano(PLANO.contas, '105').map(c => c.codigo)).toEqual(['10503']);
    expect(buscarNoPlano(PLANO.contas, '3.2').map(c => c.codigo)).toEqual(['97304']);
    expect(buscarNoPlano(PLANO.contas, 'juros').map(c => c.codigo)).toEqual(['97304']);
    expect(buscarNoPlano(PLANO.contas, '', true).map(c => c.codigo)).toEqual(['10503', '97304']);
    expect(planoDoDocumento({ contas: PLANO.contas, origem: 'arquivo' })?.contas.length).toBe(3);
    expect(planoDoDocumento({ contas: [] })).toBeNull();
  });

  it('comparar planos avisa as contas usadas no cadastro que saem', () => {
    const c = definirContaPadrao(vazio(), 'juros', '97304', PLANO, 'V', AGORA);
    const m = compararPlanos(PLANO, [{ codigo: '10503', nome: 'SICOOB S/A', ordem: 0 }, { codigo: '5', nome: 'NOVA', ordem: 1 }], c);
    expect(m).toEqual({ novas: 1, saem: 2, renomeadas: 1, usadasQueSaem: ['97304 (Juros recebidos)'] });
  });
});

describe('repositório sem acesso ao banco', () => {
  it('conta como carregado, vazio, indisponível e nunca grava', async () => {
    const gravados: string[] = [];
    const negado = (_id: string, _ok: unknown, falhou: (e: Error) => void) => { queueMicrotask(() => falhou(new Error('Missing or insufficient permissions.'))); return () => {}; };
    const avisos: string[] = [];
    const repo = criarRepoCadastro({ ouvirCadastro: negado, ouvirPlano: negado, ouvirTodos: (ok, falhou) => negado('', ok, falhou), gravarCampos: async id => { gravados.push(id); } }, false);
    repo.definirAviso(m => avisos.push(m));
    repo.cadastro('FITO', 292);
    await Promise.resolve();
    expect(repo.carregada('FITO')).toBe(true);
    expect(repo.disponivel('FITO')).toBe(false);
    expect(repo.cadastro('FITO', 292).bancos).toBeNull();
    repo.salvar('FITO', confirmarPontoDePartida(repo.cadastro('FITO', 292), pontoDePartida(292), 'V', AGORA));
    expect(gravados).toEqual([]);
    expect(avisos).toHaveLength(1);
  });
});

describe('a lista de todos os cadastros quando a leitura falha (30/10/2026)', () => {
  it('fica marcada como falha (não como "chegou vazia") e tenta de novo até chegar', async () => {
    vi.useFakeTimers();
    try {
      let tentativas = 0;
      const nada = (_id: string, _ok: unknown, _falhou: unknown) => () => {};
      const repo = criarRepoCadastro({
        ouvirCadastro: nada, ouvirPlano: nada, gravarCampos: async () => {},
        ouvirTodos: (chegou, falhou) => {
          tentativas++;
          const n = tentativas;
          queueMicrotask(() => (n === 1 ? falhou(new Error('Missing or insufficient permissions.')) : chegou([{ id: 'fito', doc: { nome: 'FITO', codigo: 292, historico: [], responsaveis: { contabil: 'Clara' } } }])));
          return () => {};
        },
      }, false);
      repo.todos();
      await Promise.resolve();
      expect(repo.todos()).toMatchObject({ carregada: true, falhou: true });
      expect(repo.todos().porId.size).toBe(0);
      await vi.advanceTimersByTimeAsync(2000);
      expect(tentativas).toBe(2);
      expect(repo.todos().falhou).toBe(false);
      expect(repo.todos().porId.get('fito')?.responsaveis?.contabil).toBe('Clara');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('repositório (memória)', () => {
  it('não grava antes de chegar; depois grava e avisa', async () => {
    const repo = criarRepoCadastroMemoria({ cadastros: {}, planos: {} });
    let avisos = 0;
    repo.assinar(() => { avisos++; });
    const antes = repo.cadastro('FITO', 292);
    expect(repo.carregada('FITO')).toBe(false);
    repo.salvar('FITO', confirmarPontoDePartida(antes, pontoDePartida(292), 'V', AGORA)); // ignorado: ainda não chegou
    await Promise.resolve();
    expect(repo.carregada('FITO')).toBe(true);
    expect(repo.cadastro('FITO', 292).bancos).toBeNull();
    repo.salvar('FITO', confirmarPontoDePartida(repo.cadastro('FITO', 292), pontoDePartida(292), 'V', AGORA));
    await Promise.resolve();
    expect(repo.cadastro('FITO', 292).bancos?.map(b => b.id)).toEqual(['sicoob']);
    repo.salvarPlano('FITO', PLANO, registrarPlano(repo.cadastro('FITO', 292), PLANO, 'V', AGORA));
    await Promise.resolve();
    expect(repo.plano('FITO')?.contas.length).toBe(3);
    repo.todos();
    await Promise.resolve();
    expect(repo.todos().carregada).toBe(true);
    expect(repo.todos().porId.get('fito')?.plano?.contas).toBe(3);
    expect(avisos).toBeGreaterThan(2);
  });
});

describe('planilha do plano em CSV', () => {
  const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
  it('lê CSV com ";" em UTF-8 e em Windows-1252 (o do Excel brasileiro)', () => {
    const csv = 'Classificação;Reduzido;Descrição;Tipo\n1;1;ATIVO;S\n1.1;10503;"BANCO SICOOB; C/ MOVIMENTO";A\n';
    const r = lerPlanoDeContas(lerPlanilhaDoPlano(enc(csv), 'plano.csv'));
    expect(r.contas.map(c => [c.codigo, c.nome, !!c.sintetica])).toEqual([['1', 'ATIVO', true], ['10503', 'BANCO SICOOB; C/ MOVIMENTO', false]]);
    const latin1 = new Uint8Array([...'Descri'].map(c => c.charCodeAt(0)).concat([0xe7, 0xe3], [...'o;C'].map(c => c.charCodeAt(0)), [0xf3], [...'digo\nSICOOB;10503\n'].map(c => c.charCodeAt(0))));
    expect(linhasDoTexto(textoDoArquivo(latin1.buffer))[0]).toEqual(['Descrição', 'Código']);
  });
});

describe('bancos que o Entregas já sabe', () => {
  const doc = { codigoOrigem: '292', ativo: true, bancos: ['sicoob', 'bb', 'mercadopago'], contasBancarias: [{ banco: 'sicoob', agencia: '3144-5', conta: '12.345-6' }, { banco: 'bb', agencia: '', conta: '1' }] };

  it('traduz os ids do Entregas e junta por código do ERP', () => {
    const m = bancosDoEntregasPorCodigo([doc, { codigoOrigem: '5', ativo: false, bancos: ['itau'] }, { codigoOrigem: 'x', bancos: ['itau'] }]);
    expect([...m.keys()]).toEqual([292]);
    expect(m.get(292)).toEqual({ bancos: ['sicoob', 'banco-do-brasil', 'mercado-pago'], contas: [{ marca: 'sicoob', agencia: '3144-5', conta: '12.345-6' }] });
    expect(contasDoEntregas(m.get(292)).map(c => c.id)).toEqual(['sicoob-31445-123456', 'banco-do-brasil', 'mercado-pago']);
  });

  it('o ponto de partida ganha a agência e a conta do banco que já estava, e os bancos que faltam', () => {
    const e = bancosDoEntregasDoDocumento(doc);
    const p = juntarComEntregas(pontoDePartida(292), e);
    expect(p.map(b => [b.id, b.agencia || '', b.conta || ''])).toEqual([
      ['sicoob', '3144-5', '12.345-6'], ['banco-do-brasil', '', ''], ['mercado-pago', '', ''],
    ]);
  });

  it('com cadastro: sugere completar o banco sem número e incluir o que falta; o que já está não aparece', () => {
    const e = bancosDoEntregasDoDocumento(doc);
    const c = confirmarPontoDePartida(vazio(), pontoDePartida(292), 'V', AGORA); // só o Sicoob, sem número
    expect(sugestoesDoEntregas(c, e).map(s => [s.tipo, s.conta.id, s.id || ''])).toEqual([
      ['completar', 'sicoob-31445-123456', 'sicoob'], ['nova', 'banco-do-brasil', ''], ['nova', 'mercado-pago', ''],
    ]);
    const completo = salvarConta(c, 'sicoob', { marca: 'sicoob', agencia: '03144-5', conta: '0012345-6' }, [], 'V', AGORA).cadastro;
    expect(sugestoesDoEntregas(completo, e).map(s => s.conta.id)).toEqual(['banco-do-brasil', 'mercado-pago']);
    expect(sugestoesDoEntregas(completo, null)).toEqual([]);
    // excluir do que o robô sabe (23/12/2026): some, fica no histórico, sobrevive ao banco e não volta com outra pontuação
    const sem = excluirSugestoes(completo, [sugestoesDoEntregas(completo, e)[0].conta], 'Vitor', new Date('2026-12-23T18:00:00Z'));
    expect(sugestoesDoEntregas(cadastroDoDocumento(sem.nome, sem.codigo, documentoDoCadastro(sem)), e).map(s => s.conta.id)).toEqual(['mercado-pago']);
    expect([sem.bancos, sem.historico[0].acao]).toEqual([completo.bancos, 'Excluiu do que o robô sabe']);
    expect(chaveDoBanco({ marca: 'sicoob', agencia: '01234-5', conta: '12.345-6' })).toBe(chaveDoBanco({ marca: 'sicoob', agencia: '1234-5', conta: '0012345-6' }));
  });
});

describe('a empresa desativada (02/12/2026: "um botão para desativar uma empresa que já foi baixada")', () => {
  it('desativa com o motivo, fica no histórico, vai e volta do documento, e reativa', () => {
    const c0 = vazio();
    expect(empresaInativa(c0)).toBe(false);
    const off = definirInativa(c0, 'BAIXADA desde 05/11/2026', 'Vitor', AGORA);
    expect(empresaInativa(off)).toBe(true);
    expect(off.inativa).toEqual({ em: AGORA.toISOString(), por: 'Vitor', motivo: 'BAIXADA desde 05/11/2026' });
    expect(off.historico[0]).toMatchObject({ acao: 'Empresa desativada', detalhe: 'BAIXADA desde 05/11/2026', por: 'Vitor' });
    expect(definirInativa(off, 'outro', 'Vitor', AGORA)).toBe(off);
    const doc = documentoDoCadastro(off);
    expect(doc.inativa).toEqual(off.inativa);
    expect(cadastroDoDocumento(off.nome, off.codigo, doc).inativa).toEqual(off.inativa);
    const on = definirInativa(off, null, 'Vitor', AGORA);
    expect(empresaInativa(on)).toBe(false);
    expect(on.historico[0]).toMatchObject({ acao: 'Empresa reativada' });
    expect('inativa' in documentoDoCadastro(on)).toBe(false);
  });
});

describe('presta serviços (a regra no Cadastro)', () => {
  it('sim, não e não informado; fica no histórico e vai para o documento', () => {
    const c0 = vazio();
    expect(c0.prestaServico).toBeUndefined();
    const sim = definirPrestaServico(c0, true, 'Vitor', AGORA);
    expect(sim.prestaServico).toBe(true);
    expect(sim.historico[0]).toMatchObject({ acao: 'Presta serviços', detalhe: 'Sim', por: 'Vitor' });
    expect(definirPrestaServico(sim, true, 'Vitor', AGORA)).toBe(sim);
    // os sócios (a etapa Bancos acha a transferência para o sócio pelo nome)
    const comSocio = definirSocios(c0, [{ nome: ' Marcos  Antonio ', cpf: '123.405.586-90' }, { nome: '', cpf: '' }], 'Vitor', AGORA);
    expect(comSocio.socios).toEqual([{ nome: 'Marcos Antonio', cpf: '12340558690' }]);
    expect(documentoDoCadastro(comSocio).socios).toEqual([{ nome: 'Marcos Antonio', cpf: '12340558690' }]);
    expect(definirSocios(comSocio, [{ nome: 'Marcos Antonio', cpf: '12340558690' }], 'Vitor', AGORA)).toBe(comSocio);
    const doc = documentoDoCadastro(sim);
    expect(doc.prestaServico).toBe(true);
    expect(cadastroDoDocumento('FITO', 292, doc).prestaServico).toBe(true);
    const nao = definirPrestaServico(sim, false, 'Vitor', AGORA);
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(nao)).prestaServico).toBe(false);
    const volta = definirPrestaServico(nao, null, 'Vitor', AGORA);
    expect('prestaServico' in documentoDoCadastro(volta)).toBe(false);
    expect(volta.historico[0].detalhe).toBe('Não informado');
  });
});

describe('os cartões da empresa (07/10/2026)', () => {
  it('cartão empresarial e vende no cartão: sim, não, não informado; vão e voltam do documento', () => {
    const c = definirCartao(definirCartao(vazio(), 'cartaoEmpresarial', true, 'Vitor', AGORA), 'vendeNoCartao', false, 'Vitor', AGORA);
    expect([c.cartaoEmpresarial, c.vendeNoCartao]).toEqual([true, false]);
    expect(c.historico[0]).toMatchObject({ acao: 'Possui maquininha', detalhe: 'Não' });
    const volta = cadastroDoDocumento('FITO', 292, documentoDoCadastro(c));
    expect([volta.cartaoEmpresarial, volta.vendeNoCartao]).toEqual([true, false]);
    expect('cartaoEmpresarial' in definirCartao(c, 'cartaoEmpresarial', null, 'Vitor', AGORA)).toBe(false);
  });
  it('as bandeiras da maquininha (21/12/2026): na ordem da grade, sem repetir; vão e voltam do documento', () => {
    const c = definirBandeiraDoCartao(definirBandeiraDoCartao(vazio(), 'getnet', true, 'Vitor', AGORA), 'cielo', true, 'Vitor', AGORA);
    expect(c.bandeirasDoCartao).toEqual(['cielo', 'getnet']);
    expect(c.historico[0]).toMatchObject({ acao: 'Bandeiras da maquininha', detalhe: 'Cielo: sim' });
    expect(definirBandeiraDoCartao(c, 'cielo', true, 'Vitor', AGORA)).toBe(c);
    expect(cadastroDoDocumento('FITO', 292, { ...documentoDoCadastro(c), bandeirasDoCartao: ['getnet', 'x', 'cielo'] }).bandeirasDoCartao).toEqual(['cielo', 'getnet']);
    expect(definirBandeiraDoCartao(c, 'cielo', false, 'Vitor', AGORA).bandeirasDoCartao).toEqual(['getnet']);
  });

  it('a maquininha de uma vez, com a conta de cada bandeira (21/12/2026): só as marcadas ficam com conta; vai e volta do documento', () => {
    const c = definirMaquininha(vazio(), ['getnet', 'cielo'], { cielo: ' 90657 ', getnet: '90658', stone: '90659' }, 'Vitor', AGORA);
    expect(c.bandeirasDoCartao).toEqual(['cielo', 'getnet']);
    expect(c.contasDasBandeiras).toEqual({ cielo: '90657', getnet: '90658' });
    expect(c.historico[0]).toMatchObject({ acao: 'Bandeiras da maquininha', detalhe: 'Cielo (90657), Getnet (90658)' });
    expect(definirMaquininha(c, ['cielo', 'getnet'], { cielo: '90657', getnet: '90658' }, 'Vitor', AGORA)).toBe(c);
    const doc = cadastroDoDocumento('FITO', 292, { ...documentoDoCadastro(c), contasDasBandeiras: { ...c.contasDasBandeiras, x: '1', rede: 'abc' } });
    expect(doc.contasDasBandeiras).toEqual({ cielo: '90657', getnet: '90658' });
    const d = definirContaDaBandeira(c, 'getnet', '', 'Vitor', AGORA);
    expect(d.contasDasBandeiras).toEqual({ cielo: '90657' });
    expect(d.historico[0]).toMatchObject({ acao: 'Conta da bandeira', detalhe: 'Getnet: sem conta' });
    const v = definirContaDeVendas(c, 'comercio', '40101', 'Vitor', AGORA);
    expect(v.contasDeVendas).toEqual({ comercio: '40101' });
    expect(v.historico[0]).toMatchObject({ acao: 'Conta de vendas', detalhe: 'Comércio: 40101' });
    expect(cadastroDoDocumento('FITO', 292, { ...documentoDoCadastro(v), contasDeVendas: { comercio: '40101', x: '1' } }).contasDeVendas).toEqual({ comercio: '40101' });    const t = definirContasDoCartao(c, { taxas: '32032', caixa: '10101' }, 'Vitor', AGORA);
    expect(t.contasDoCartao).toEqual({ taxas: '32032', caixa: '10101' });
    expect(t.historico[0]).toMatchObject({ acao: 'Contas do cartão', detalhe: 'Taxas: 32032 · Caixa: 10101' });
    expect(definirContasDoCartao(t, { taxas: '32032', caixa: '10101' }, 'Vitor', AGORA)).toBe(t);
    expect(cadastroDoDocumento('FITO', 292, { ...documentoDoCadastro(t), contasDoCartao: { taxas: '32032', caixa: 'x' } }).contasDoCartao).toEqual({ taxas: '32032' });
  });
  it('a conta do cartão fica nas contas padrão, e o Creditor gravando as dele não a apaga', () => {
    const c = definirContaPadrao(vazio(), 'cartao', '21105', null, 'Vitor', AGORA);
    expect(c.contasPadrao?.contas.cartao).toBe('21105');
    const doCreditor = comContasPadrao(c, { contas: { banco: '10503' }, nomes: {} }, 'Creditor', AGORA);
    expect(doCreditor.contasPadrao?.contas).toEqual({ banco: '10503', cartao: '21105' });
  });
});

describe('o pagamento do pró-labore (14/10/2026)', () => {
  it('a conta do crédito e o dia útil, salvos e de volta do documento, com o histórico', () => {
    const c = definirPagamentoDoProLabore(vazio(), { contaCredito: '10.101' }, 'Vitor', AGORA);
    expect(c.proLabore).toEqual({ contaCredito: '10101' });
    const c2 = definirPagamentoDoProLabore(c, { diaUtil: 3 }, 'Vitor', AGORA);
    expect(c2.proLabore).toEqual({ contaCredito: '10101', diaUtil: 3 });
    expect(c2.historico[0]).toMatchObject({ acao: 'Pagamento do pró-labore', detalhe: 'crédito 10101 · 3º dia útil' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c2)).proLabore).toEqual({ contaCredito: '10101', diaUtil: 3 });
    expect(definirPagamentoDoProLabore(c2, { diaUtil: 3 }, 'Vitor', AGORA)).toBe(c2);
    expect(definirPagamentoDoProLabore(c2, { diaUtil: 9 }, 'Vitor', AGORA).proLabore?.diaUtil).toBe(5);
  });
});

describe('a nota de honorário (07/10/2026)', () => {
  it('sim, não, não informado; vai e volta do documento, com o histórico', () => {
    const c = definirNotaDeHonorario(vazio(), false, 'Vitor', AGORA);
    expect(c.emiteNotaHonorario).toBe(false);
    expect(c.historico[0]).toMatchObject({ acao: 'Nota de honorário', detalhe: 'Não' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).emiteNotaHonorario).toBe(false);
    expect(definirNotaDeHonorario(c, false, 'Vitor', AGORA)).toBe(c);
    const nada = definirNotaDeHonorario(c, null, 'Vitor', AGORA);
    expect('emiteNotaHonorario' in nada).toBe(false);
    expect('emiteNotaHonorario' in documentoDoCadastro(nada)).toBe(false);
  });
});

// 26/11/2026: "queria cadastrar a empresa manualmente tbm, ter essa opcao"
describe('os dados digitados à mão', () => {
  it('guarda, vai e volta do documento, registra só o que mudou e o vazio tira', () => {
    const c = definirDadosManuais(vazio(), { fantasia: '  Fito  Alimentos ', inscricaoEstadual: '001.234', endereco: '' }, 'Vitor', AGORA);
    expect(c.manual).toEqual({ fantasia: 'Fito Alimentos', inscricaoEstadual: '001.234' });
    expect(c.historico[0]).toMatchObject({ acao: 'Dados da empresa', detalhe: 'Nome fantasia: Fito Alimentos · Inscrição estadual: 001.234' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).manual).toEqual(c.manual);
    expect(definirDadosManuais(c, { fantasia: 'Fito Alimentos' }, 'Vitor', AGORA)).toBe(c);
    const sem = definirDadosManuais(definirDadosManuais(c, { fantasia: '' }, 'Vitor', AGORA), { inscricaoEstadual: '' }, 'Vitor', AGORA);
    expect('manual' in sem).toBe(false);
    expect('manual' in documentoDoCadastro(sem)).toBe(false);
  });
});

describe('está no SCI (24/11/2026)', () => {
  // 26/11/2026: "Data tambem, porque a partir de tal competencia entra na sci"
  it('a competência de entrada no SCI: só com a empresa no SCI, vai e volta do documento e sai ao desligar', () => {
    expect(definirSciDesde(vazio(), '2026-05', 'Vitor', AGORA).sciDesde).toBeUndefined();
    const c = definirSciDesde(definirNoSci(vazio(), true, 'Vitor', AGORA), '2026-05', 'Vitor', AGORA);
    expect(c.sciDesde).toBe('2026-05');
    expect(c.historico[0]).toMatchObject({ acao: 'Está no SCI', detalhe: 'Desde 05/2026' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).sciDesde).toBe('2026-05');
    expect(definirSciDesde(c, '2026-13', 'Vitor', AGORA)).toBe(c);
    expect(definirSciDesde(c, '', 'Vitor', AGORA).sciDesde).toBeUndefined();
    expect('sciDesde' in definirNoSci(c, false, 'Vitor', AGORA)).toBe(false);
  });
  it('liga e desliga; vai e volta do documento, com o histórico', () => {
    const c = definirNoSci(vazio(), true, 'Vitor', AGORA);
    expect(c.noSci).toBe(true);
    expect(c.historico[0]).toMatchObject({ acao: 'Está no SCI', detalhe: 'Sim' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).noSci).toBe(true);
    expect(definirNoSci(c, true, 'Vitor', AGORA)).toBe(c);
    const fora = definirNoSci(c, false, 'Vitor', AGORA);
    expect('noSci' in fora).toBe(false);
    expect('noSci' in documentoDoCadastro(fora)).toBe(false);
    expect(fora.historico[0]).toMatchObject({ detalhe: 'Não' });
  });
  it('o plano de contas do SCI vai junto, e sai ao desligar', () => {
    const c = definirNoSci(vazio(), true, 'Vitor', AGORA, '90011');
    expect(c).toMatchObject({ noSci: true, planoSci: '90011' });
    expect(c.historico[0]).toMatchObject({ detalhe: 'Sim, plano 90011' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).planoSci).toBe('90011');
    expect(definirNoSci(c, true, 'Vitor', AGORA, '90113').planoSci).toBe('90113');
    expect(definirNoSci(c, true, 'Vitor', AGORA)).toBe(c);
    const fora = definirNoSci(c, false, 'Vitor', AGORA);
    expect('planoSci' in fora).toBe(false);
    expect(cadastroDoDocumento('FITO', 292, { nome: 'FITO', historico: [], planoSci: '90011' }).planoSci).toBeUndefined();
  });
});

describe('o contato da empresa para o Mandei (07/10/2026)', () => {
  it('e-mail e WhatsApp (só os números); inválido não grava; vazio tira; vai e volta do documento', () => {
    let c = definirContato(vazio(), 'whatsapp', '(38) 99999-8888', 'Vitor', AGORA);
    c = definirContato(c, 'email', ' financeiro@fito.com.br ', 'Vitor', AGORA);
    expect(c.contato).toEqual({ whatsapp: '38999998888', email: 'financeiro@fito.com.br' });
    expect(c.historico[0]).toMatchObject({ acao: 'E-mail da empresa', detalhe: 'financeiro@fito.com.br' });
    expect(definirContato(c, 'email', 'sem-arroba', 'Vitor', AGORA)).toBe(c);
    expect(definirContato(c, 'whatsapp', '123', 'Vitor', AGORA)).toBe(c);
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).contato).toEqual(c.contato);
    const sem = definirContato(definirContato(c, 'email', '', 'Vitor', AGORA), 'whatsapp', '', 'Vitor', AGORA);
    expect('contato' in sem).toBe(false);
    expect('contato' in documentoDoCadastro(sem)).toBe(false);
  });
});

describe('o contato que o Entregas já tem do cliente (08/10/2026)', () => {
  it('o primeiro e-mail válido e o telefone só com os números; inativo, sem código ou sem contato fica de fora', () => {
    const m = contatosDoEntregasPorCodigo([
      { codigoOrigem: '292', email: ' Financeiro@Fito.com.br ', telefone: '(38) 99999-8888' },
      { codigoOrigem: '309', email: '', emails: ['sem-arroba', 'contato@x.com'], telefone: '123' },
      { codigoOrigem: '10', ativo: false, email: 'a@b.com' },
      { codigoOrigem: '11' },
      { email: 'sem@codigo.com' },
    ]);
    expect(m.get(292)).toEqual({ email: 'financeiro@fito.com.br', whatsapp: '38999998888' });
    expect(m.get(309)).toEqual({ email: 'contato@x.com', whatsapp: '' });
    expect([...m.keys()]).toEqual([292, 309]);
  });
});

describe('o regime (13/10/2026)', () => {
  it('escolhe, vai e volta do documento, com o histórico; null volta para o da lista', () => {
    const c = definirRegime(vazio(), 'Presumido', 'Vitor', AGORA);
    expect(regimeDoCadastro(c)).toBe('Presumido');
    expect(c.historico[0]).toMatchObject({ acao: 'Regime', detalhe: 'Da lista → Presumido' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).regime).toBe('Presumido');
    expect(definirRegime(c, 'Presumido', 'Vitor', AGORA)).toBe(c);
    const nada = definirRegime(c, null, 'Vitor', AGORA);
    expect('regime' in documentoDoCadastro(nada)).toBe(false);
    // regime estranho no banco fica de fora
    expect(cadastroDoDocumento('FITO', 292, { nome: 'FITO', historico: [], regime: 'Lucro Arbitrado' }).regime).toBeUndefined();
  });
});

describe('o regime do Entregas (13/10/2026)', () => {
  it('o enquadramento; sem ele, a Receita (Simples ou MEI); e quando a Receita discorda', async () => {
    const { regimesDoEntregasPorCodigo, regimeDoEntregas, receitaDiscorda } = await import('./entregas');
    const m = regimesDoEntregasPorCodigo([
      { codigoOrigem: '292', enquadramento: 'Presumido', receita: { simples: false } },
      { codigoOrigem: '14', enquadramento: '', receita: { mei: true } },
      { codigoOrigem: '58', receita: { simples: false } },
      { codigoOrigem: '483', enquadramento: 'Simples', receita: { simples: false } },
      { codigoOrigem: '', enquadramento: 'Real' },
      { codigoOrigem: '7', enquadramento: 'Lucro Arbitrado' },
    ]);
    expect(regimeDoEntregas(m.get(292))).toBe('Presumido');
    expect(regimeDoEntregas(m.get(14))).toBe('MEI');
    expect(regimeDoEntregas(m.get(58))).toBe('');
    expect(m.has(7)).toBe(false);
    expect(receitaDiscorda('Simples', m.get(483))).toBe(true);
    expect(receitaDiscorda('Presumido', m.get(292))).toBe(false);
    expect(receitaDiscorda('Presumido', { enquadramento: '', receita: 'Simples' })).toBe(true);
  });
});

describe('os dados da empresa no Entregas (14/10/2026)', () => {
  it('a identificação e a Receita por código', async () => {
    const { dadosDaEmpresaNoEntregasPorCodigo } = await import('./entregas');
    const m = dadosDaEmpresaNoEntregasPorCodigo([
      { codigoOrigem: '462', documento: '11.222.333/0001-81', nomeFantasia: '3M', inscricaoEstadual: '001', endereco: 'Rua A, 1', cidade: 'Taiobeiras',
        receita: { razaoSocial: '3M EMPREENDIMENTOS', situacao: 'ativa', cnae: '0210-1/01', cnaeDescricao: 'Cultivo de eucalipto', socios: ['FULANO', ''], abertura: '2010-01-02' } },
      { codigoOrigem: '', documento: '1' },
      { codigoOrigem: '7' },
    ]);
    expect(m.get(462)?.documento).toBe('11222333000181');
    expect(m.get(462)?.receita).toMatchObject({ razaoSocial: '3M EMPREENDIMENTOS', situacao: 'ATIVA', socios: ['FULANO'] });
    expect(m.has(7)).toBe(false);
  });
});

describe('gravar só o que mudou no cadastro (30/10/2026)', () => {
  it('os campos que mudaram, o que a pessoa tirou e o histórico só quando muda (ou na criação)', () => {
    const antes = definirRegime(vazio(), 'Simples', 'V', AGORA);
    const sim = definirCartao(antes, 'cartaoEmpresarial', true, 'V', AGORA);
    const g = gravacaoDoCadastro(antes, sim);
    expect(Object.keys(g.campos).sort()).toEqual(['atualizadoEm', 'cartaoEmpresarial', 'codigo', 'historico', 'nome']);
    expect(g.apagar).toEqual([]);
    expect(g.campos).not.toHaveProperty('regime');
    expect(gravacaoDoCadastro(antes, definirRegime(antes, null, 'V', AGORA)).apagar).toEqual(['regime']);
    expect(gravacaoDoCadastro(antes, antes).campos).toEqual({ nome: 'FITO', codigo: 292, atualizadoEm: documentoDoCadastro(antes).atualizadoEm });
    expect(gravacaoDoCadastro(antes, antes, false).campos).toHaveProperty('historico');
  });
  // 19/11/2026: a 610 (e a 332 e a 580) tinha bancos e contasPadrao gravados como null pela importação de 13/10; a regra do
  // banco só aceita os dois ausentes ou do tipo certo, e recusava toda gravação ("Missing or insufficient permissions")
  it('o campo null que a regra do banco recusa vai junto para apagar', () => {
    expect(camposNulosQueORegraRecusa({ nome: 'GAS', bancos: null, contasPadrao: null, codigo: null })).toEqual(['bancos', 'contasPadrao']);
    expect(camposNulosQueORegraRecusa({ nome: 'GAS', bancos: [], contasPadrao: {} })).toEqual([]);
    expect(camposNulosQueORegraRecusa(null)).toEqual([]);
    const antes = vazio();
    const g = gravacaoDoCadastro(antes, definirCartao(antes, 'vendeNoCartao', true, 'V', AGORA), true, ['bancos', 'contasPadrao']);
    expect(g.apagar).toEqual(['bancos', 'contasPadrao']);
    // quem cadastra os bancos agora grava a lista (não apaga)
    const comBancos = confirmarPontoDePartida(antes, pontoDePartida(292), 'V', AGORA);
    const g2 = gravacaoDoCadastro(antes, comBancos, true, ['bancos', 'contasPadrao']);
    expect(g2.campos).toHaveProperty('bancos');
    expect(g2.apagar).toEqual(['contasPadrao']);
  });
  it('a empresa com bancos null no banco volta a gravar, e o salvar diz se gravou', async () => {
    // o documento como estava no banco, e a regra do banco: bancos ou contasPadrao null no documento final = recusa
    let banco: Record<string, unknown> = { nome: 'GAS TAIOBEIRAS LTDA', codigo: 610, bancos: null, contasPadrao: null, historico: [] };
    const recebidos: { campos: Record<string, unknown>; apagar: readonly string[] }[] = [];
    const repo = criarRepoCadastro({
      ouvirCadastro: (_id, chegou) => { queueMicrotask(() => chegou(banco)); return () => {}; },
      ouvirPlano: (_id, chegou) => { queueMicrotask(() => chegou(null)); return () => {}; },
      ouvirTodos: () => () => {},
      async gravarCampos(_id, campos, apagar) {
        recebidos.push({ campos, apagar });
        const final: Record<string, unknown> = { ...banco, ...campos };
        for (const k of apagar) delete final[k];
        if (final.bancos === null || final.contasPadrao === null) throw new Error('Missing or insufficient permissions.');
        banco = final;
      },
    }, false);
    repo.cadastro('GAS TAIOBEIRAS LTDA', 610);
    await Promise.resolve(); await Promise.resolve();
    expect(repo.carregada('GAS TAIOBEIRAS LTDA')).toBe(true);
    const ok = await repo.salvar('GAS TAIOBEIRAS LTDA', definirSocios(repo.cadastro('GAS TAIOBEIRAS LTDA', 610), [{ nome: 'SÓCIA', cpf: '' }], 'V', AGORA));
    expect(ok).toBe(true);
    expect(recebidos[0].apagar).toEqual(['bancos', 'contasPadrao']);
    expect(banco).not.toHaveProperty('bancos');
    expect(banco).not.toHaveProperty('contasPadrao');
    expect(banco).toMatchObject({ socios: [{ nome: 'SÓCIA', cpf: '' }] });
  });
  it('o salvar devolve false quando o banco recusa', async () => {
    const porta = portaCadastroMemoria({ cadastros: { fito: { nome: 'FITO', codigo: 292, historico: [] } }, planos: {} });
    const avisos: string[] = [];
    const repo = criarRepoCadastro({ ...porta, gravarCampos: async () => { throw new Error('Missing or insufficient permissions.'); } }, true);
    repo.definirAviso(m => avisos.push(m));
    repo.cadastro('FITO', 292);
    await Promise.resolve(); await Promise.resolve();
    expect(await repo.salvar('FITO', definirCartao(repo.cadastro('FITO', 292), 'vendeNoCartao', true, 'V', AGORA))).toBe(false);
    expect(avisos[0]).toMatch(/insufficient permissions/);
  });
  it('a lista mostra na hora o que foi gravado aqui, mesmo com o espelho atrasado, e volta se o banco recusa', async () => {
    const velho = { nome: 'FITO', codigo: 292, historico: [], atualizadoEm: '2026-12-01T10:00:00.000Z' };
    const porta = portaCadastroMemoria({ cadastros: { fito: velho }, planos: {} });
    let entregar: (docs: { id: string; doc: Record<string, unknown> }[]) => void = () => {};
    let recusa = false;
    const repo = criarRepoCadastro({
      ...porta,
      ouvirTodos: chegou => { entregar = chegou; chegou([{ id: 'fito', doc: velho }]); return () => {}; },
      gravarCampos: (...a) => (recusa ? Promise.reject(new Error('Missing or insufficient permissions.')) : porta.gravarCampos(...a)),
    }, true);
    repo.definirAviso(() => {});
    repo.todos();
    await repo.obter('FITO', 292);
    const naLista = () => repo.todos().porId.get('fito')?.vendeNoCartao === true;
    const mudar = (v: boolean, ts: string) => repo.salvar('FITO', definirCartao(repo.cadastro('FITO', 292), 'vendeNoCartao', v, 'V', new Date(ts)));
    const g = mudar(true, '2026-12-30T12:00:00.000Z');
    expect(naLista()).toBe(true); // antes de o banco responder
    await g;
    entregar([{ id: 'fito', doc: velho }]); // o espelho ainda velho não desfaz a marca
    expect(naLista()).toBe(true);
    await mudar(false, '2026-12-30T12:00:02.000Z'); // o segundo clique parte do estado certo
    expect(naLista()).toBe(false);
    // o espelho mais novo, com a mudança de outra pessoa, vale
    entregar([{ id: 'fito', doc: { ...velho, vendeNoCartao: true, atualizadoEm: '2026-12-30T12:05:00.000Z' } }]);
    expect(naLista()).toBe(true);
    recusa = true;
    const r = mudar(true, '2026-12-30T12:06:00.000Z');
    expect(await r).toBe(false);
    expect(repo.todos().porId.get('fito')?.atualizadoEm).toBe('2026-12-30T12:05:00.000Z');
  });
  it('o campo que esta versão não conhece fica no banco (a aba antiga não apaga o novo)', async () => {
    const porta = portaCadastroMemoria({ cadastros: { fito: { nome: 'FITO', codigo: 292, historico: [], regime: 'Simples', campoDoFuturo: { a: 1 } } }, planos: {} });
    const recebidos: { campos: Record<string, unknown>; apagar: readonly string[] }[] = [];
    const repo = criarRepoCadastro({ ...porta, gravarCampos: (id, campos, apagar, plano) => { recebidos.push({ campos, apagar }); return porta.gravarCampos(id, campos, apagar, plano); } }, true);
    repo.cadastro('FITO', 292);
    await Promise.resolve(); await Promise.resolve();
    expect(repo.carregada('FITO')).toBe(true);
    repo.salvar('FITO', definirCartao(repo.cadastro('FITO', 292), 'vendeNoCartao', true, 'V', AGORA));
    await Promise.resolve();
    expect(recebidos[0].campos).not.toHaveProperty('regime');
    let doc: Record<string, unknown> | null = null;
    porta.ouvirCadastro('fito', d => { doc = d; }, () => {});
    await Promise.resolve();
    expect(doc).toMatchObject({ regime: 'Simples', vendeNoCartao: true, campoDoFuturo: { a: 1 } });
  });
});

// o lembrete de vencimento por cliente (17/11/2026, o dono: "quero que a parte de vencimento tenha como escolher por cliente")
describe('o lembrete de vencimento da empresa', () => {
  it('mandar, não mandar e como o escritório; vai e volta do documento, com o histórico', () => {
    const c = definirLembreteDeVencimento(vazio(), { modo: 'sim', diasAntes: 1 }, 'Vitor', AGORA);
    expect(c.lembreteVencimento).toEqual({ modo: 'sim', diasAntes: 1 });
    expect(c.historico[0]).toMatchObject({ acao: 'Lembrete de vencimento', detalhe: 'Enviar, 1 dia(s) antes' });
    expect(cadastroDoDocumento('FITO', 292, documentoDoCadastro(c)).lembreteVencimento).toEqual({ modo: 'sim', diasAntes: 1 });
    expect(definirLembreteDeVencimento(c, { modo: 'sim', diasAntes: 1 }, 'Vitor', AGORA)).toBe(c);
    const nao = definirLembreteDeVencimento(c, { modo: 'nao' }, 'Vitor', AGORA);
    expect(nao.lembreteVencimento).toEqual({ modo: 'nao' });
    const padrao = definirLembreteDeVencimento(nao, null, 'Vitor', AGORA);
    expect('lembreteVencimento' in documentoDoCadastro(padrao)).toBe(false);
    expect(cadastroDoDocumento('FITO', 292, { ...documentoDoCadastro(padrao), lembreteVencimento: { modo: 'talvez' } }).lembreteVencimento).toBeUndefined();
  });
});

describe('CNPJ com letras (28/12/2026)', () => {
  it('grava, relê do banco e diz o erro certo', () => {
    const c = definirDocumento(vazio(), '12.abc.345/01de-35', 'Savio', AGORA);
    expect('erro' in c ? c.erro : c.cnpj).toBe('12ABC34501DE35');
    expect(definirDocumento(vazio(), '12ABC34501DE36', 'Savio', AGORA)).toEqual({ erro: 'CNPJ inválido: confira os caracteres.' });
    expect(cadastroDoDocumento('FITO', 292, { cnpj: '12ABC34501DE35' }).cnpj).toBe('12ABC34501DE35');
    expect(cadastrarEmpresa('Inventada', 9, 'Simples', 'Savio', AGORA, '12ABC34501DE35').cnpj).toBe('12ABC34501DE35');
  });
});
