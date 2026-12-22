import { describe, expect, it } from 'vitest';
import { CLIENTES_DO_DP, EMPRESAS_COM_DP, FORA_DO_DP, SO_DO_DP, clienteDoDp, clientesDoDp, usarEmpresasNovasNoDp } from '../../empresas/dp';
import { EMPRESAS } from '../../empresas/lista';
import { empresasDaRotina, etapaNoMes, execucaoNova } from '../regras/execucao';
import { ROTINA_DP } from './dp';
import { rotinaDo } from './rotinaDo';

describe('rotina do DP (o Checklist Folha)', () => {
  it('é a rotina do departamento dp, com uma etapa por obrigação e o envio', () => {
    expect(rotinaDo('dp')).toBe(ROTINA_DP);
    expect(ROTINA_DP.etapas.map(e => e.obrigacaoDp)).toEqual(['recibos', 'folha', 's1200', 's1210', 's1299', 'dctfweb', 'darf', 'fgts', 'econsignado', 'reinf', 'envio']);
    for (const e of ROTINA_DP.etapas) expect(e.checklist?.length).toBeGreaterThan(0);
  });
  it('a planilha: 232 clientes, cada um com as obrigações do movimento', () => {
    // 233 com a 614 (CASA VEREDAS BAR LTDA, Sem Movimento; 11/11/2026)
    expect(CLIENTES_DO_DP).toHaveLength(232);
    // 234 com a 615 (VPS SERVICOS LTDA, criada pelo Cadastro; 17/12/2026)
    // 232 sem a 449 (GRANMIX - MATRIZ) e a 558 (RENALD C FILHO & CIA), marcadas para sair do DP (22/12/2026)
    expect(CLIENTES_DO_DP.some(c => FORA_DO_DP.has(c.codigo))).toBe(false);
    expect(CLIENTES_DO_DP.find(c => c.codigo === 615)).toMatchObject({ nome: 'VPS SERVICOS LTDA', movimento: 'Folha' });
    expect(CLIENTES_DO_DP.find(c => c.codigo === 614)).toMatchObject({ nome: 'CASA VEREDAS BAR LTDA', movimento: 'Sem Movimento', obrigacoes: ['s1299', 'dctfweb'] });
    const semMov = CLIENTES_DO_DP.filter(c => c.movimento === 'Sem Movimento');
    expect(semMov.every(c => c.obrigacoes.includes('s1299') && !c.obrigacoes.includes('folha'))).toBe(true);
  });
  it('só entram as etapas das obrigações que a empresa tem', () => {
    const folha = CLIENTES_DO_DP.find(c => c.movimento === 'Folha' && c.obrigacoes.length === 8)!;
    const semMov = CLIENTES_DO_DP.find(c => c.movimento === 'Sem Movimento' && c.obrigacoes.length === 2)!;
    const ex = (codigo: number) => execucaoNova('X', codigo, '2026-09', 'dp');
    expect(ROTINA_DP.etapas.filter(e => etapaNoMes(ex(folha.codigo), e.id))).toHaveLength(folha.reinfAutorizada ? 10 : 9);
    expect(ROTINA_DP.etapas.filter(e => etapaNoMes(ex(semMov.codigo), e.id)).map(e => e.id)).toEqual(['dp-s1299', 'dp-dctfweb', ...(semMov.reinfAutorizada ? ['dp-reinf'] : []), 'dp-envio']);
    // sem nenhuma obrigação (Apenas REINF): nem o envio; só a REINF, quando tem (05/11/2026: todas as do Fiscal têm)
    const nada = CLIENTES_DO_DP.find(c => !c.obrigacoes.length)!;
    expect(ROTINA_DP.etapas.filter(e => etapaNoMes(ex(nada.codigo), e.id)).map(e => e.id)).toEqual(nada.reinfAutorizada ? ['dp-reinf'] : []);
  });
  it('o DP trabalha os clientes da planilha; o Contábil e o Fiscal não veem os que só o DP tem', () => {
    expect(empresasDaRotina('dp', EMPRESAS_COM_DP)).toHaveLength(CLIENTES_DO_DP.length);
    expect(empresasDaRotina('contabil', EMPRESAS_COM_DP)).toHaveLength(EMPRESAS.length);
    // os que só o DP tem ficam fora da lista do escritório (06/11/2026: a 613 entrou na lista e hoje nenhum fica de fora)
    expect(SO_DO_DP.every(e => !EMPRESAS.some(x => x.codigo === e.codigo))).toBe(true);
  });
});

describe('o DP no cadastro da empresa (responsáveis e parâmetros)', () => {
  it('grava e lê o responsável e os parâmetros do DP; o que não mudou vale o da planilha', async () => {
    const { cadastroVazio, definirResponsavel, definirParametrosDp, documentoDoCadastro, cadastroDoDocumento } = await import('../../empresas/cadastro/regras');
    const { clienteDoDpNoCadastro } = await import('../../empresas/dp');
    const base = CLIENTES_DO_DP.find(c => c.movimento === 'Folha' && c.obrigacoes.length === 8)!;
    let c = cadastroVazio(base.nome, base.codigo);
    c = definirResponsavel(c, 'fiscal', 'Gustavo.P', 'Vitor', new Date('2026-10-06T12:00:00Z'));
    c = definirParametrosDp(c, { movimento: 'Sem Movimento', obrigacoes: ['s1299', 'dctfweb'] }, 'Vitor', new Date('2026-10-06T12:00:00Z'));
    const lido = cadastroDoDocumento(base.nome, base.codigo, documentoDoCadastro(c));
    expect(lido.responsaveis).toEqual({ fiscal: 'Gustavo.P' });
    const cli = clienteDoDpNoCadastro(base, lido);
    expect(cli.responsavel).toBe('Gustavo.P');
    expect(cli.movimento).toBe('Sem Movimento');
    expect(cli.obrigacoes).toEqual(['s1299', 'dctfweb']);
    expect(cli.entrega).toBe(base.entrega);
    // voltar à planilha
    const volta = definirParametrosDp(lido, { movimento: null, obrigacoes: null }, 'Vitor', new Date());
    expect(clienteDoDpNoCadastro(base, volta).obrigacoes).toEqual(base.obrigacoes);
    expect(lido.historico.length).toBe(2);
  });
  it('por competência: vale dela em diante, até a próxima; desfazer tira só aquela', async () => {
    const { cadastroVazio, definirParametrosDp, documentoDoCadastro, cadastroDoDocumento, voltarDpAPlanilha } = await import('../../empresas/cadastro/regras');
    const { clienteDoDpNoCadastro } = await import('../../empresas/dp');
    const base = CLIENTES_DO_DP.find(c => c.movimento === 'Folha')!;
    const d = new Date('2026-10-07T12:00:00Z');
    let c = cadastroVazio(base.nome, base.codigo);
    c = definirParametrosDp(c, { movimento: 'Sem Movimento' }, 'Vitor', d, '2026-11');
    c = definirParametrosDp(c, { movimento: 'Pró-Labore', entrega: 'Malote' }, 'Vitor', d, '2027-02');
    c = cadastroDoDocumento(base.nome, base.codigo, documentoDoCadastro(c));
    expect(clienteDoDpNoCadastro(base, c, '2026-10').movimento).toBe('Folha');
    expect(clienteDoDpNoCadastro(base, c, '2026-11').movimento).toBe('Sem Movimento');
    expect(clienteDoDpNoCadastro(base, c, '2027-01').movimento).toBe('Sem Movimento');
    expect(clienteDoDpNoCadastro(base, c, '2027-03').movimento).toBe('Pró-Labore');
    expect(clienteDoDpNoCadastro(base, c, '2027-03').entrega).toBe('Malote');
    expect(c.historico[0].detalhe).toContain('a partir de 02/2027');
    const sem = voltarDpAPlanilha(c, 'Vitor', d, '2026-11');
    expect(clienteDoDpNoCadastro(base, sem, '2027-01').movimento).toBe('Folha');
    expect(clienteDoDpNoCadastro(base, voltarDpAPlanilha(c, 'Vitor', d), '2027-03').movimento).toBe('Folha');
  });
});

describe('as categorias novas de obrigações do DP', () => {
  it('cria pelo nome (id x-), recusa repetida e vale no cliente junto das da planilha', async () => {
    const { novaCategoriaDoDp, categoriasDoDpDoDocumento, clienteDoDpNoCadastro } = await import('../../empresas/dp');
    const { cadastroVazio, definirParametrosDp } = await import('../../empresas/cadastro/regras');
    const c1 = novaCategoriaDoDp('  Vale Transporte ', 'VT', 'guias', []);
    expect(c1).toEqual({ id: 'x-vale-transporte', nome: 'Vale Transporte', rotulo: 'VT', parte: 'guias' });
    expect(novaCategoriaDoDp('vale transporte', '', 'outras', [c1 as never])).toEqual({ erro: 'Já existe uma obrigação com esse nome.' });
    expect(novaCategoriaDoDp('FGTS Digital', '', 'guias', [])).toEqual({ erro: 'Já existe uma obrigação com esse nome.' });
    expect(novaCategoriaDoDp('  ', '', 'guias', [])).toEqual({ erro: 'Dê um nome à categoria.' });
    expect(categoriasDoDpDoDocumento({ lista: [c1, { id: 'ruim', nome: 'x' }, { id: 'x-sindicato', nome: 'Sindicato', parte: 'nada' }] }))
      .toEqual([c1, { id: 'x-sindicato', nome: 'Sindicato', rotulo: 'Sindicato', parte: 'outras' }]);
    const base = CLIENTES_DO_DP.find(c => c.movimento === 'Folha')!;
    const cad = definirParametrosDp(cadastroVazio(base.nome, base.codigo), { obrigacoes: ['x-vale-transporte', 'folha', 'nao-existe'] }, 'Vitor', new Date('2026-10-08T12:00:00Z'));
    expect(clienteDoDpNoCadastro(base, cad).obrigacoes).toEqual(['folha', 'x-vale-transporte']);
  });
});

describe('a transferência de responsável (com o aceite do emitente e do destinatário)', () => {
  it('só muda o responsável com os dois aceites; a recusa derruba o pedido', async () => {
    const cad = await import('../../empresas/cadastro/regras');
    const agora = new Date('2026-10-07T12:00:00Z');
    let c = cad.definirResponsavel(cad.cadastroVazio('EMPRESA X', 1), 'fiscal', 'Heverton', 'Vitor', agora);
    // pedido pelo admin: falta o aceite dos dois
    const r = cad.pedirTransferencia(c, 'fiscal', 'Heverton', 'Nilma', 'Vitor', agora);
    expect(r.erro).toBeNull();
    c = r.cadastro;
    expect(cad.faltamAceitar(c.transferencias!.fiscal!)).toEqual(['Heverton', 'Nilma']);
    expect(cad.transferenciasParaResponder([c], 'Nilma').map(x => x.papel)).toEqual(['destinatario']);
    // um terceiro não muda nada
    expect(cad.responderTransferencia(c, 'fiscal', 'Fabiana', true, agora)).toBe(c);
    c = cad.responderTransferencia(c, 'fiscal', 'heverton', true, agora);
    expect(c.responsaveis?.fiscal).toBe('Heverton');
    c = cad.responderTransferencia(c, 'fiscal', 'Nilma', true, agora);
    expect(c.responsaveis?.fiscal).toBe('Nilma');
    expect(c.transferencias?.fiscal).toBeUndefined();
    // pedido pelo próprio emitente já leva o aceite dele; o destinatário recusa
    const r2 = cad.pedirTransferencia(c, 'fiscal', 'Nilma', 'Adivania', 'Nilma', agora);
    expect(cad.faltamAceitar(r2.cadastro.transferencias!.fiscal!)).toEqual(['Adivania']);
    const recusada = cad.responderTransferencia(r2.cadastro, 'fiscal', 'Adivania', false, agora);
    expect(recusada.transferencias?.fiscal).toBeUndefined();
    expect(recusada.responsaveis?.fiscal).toBe('Nilma');
    // o pedido sobrevive ao documento do banco
    const lido = cad.cadastroDoDocumento('EMPRESA X', 1, cad.documentoDoCadastro(r2.cadastro));
    expect(lido.transferencias?.fiscal?.para).toBe('Adivania');
    expect(cad.pedirTransferencia(c, 'fiscal', 'Nilma', 'Nilma', 'Vitor', agora).erro).toMatch(/já é de/);
  });

  it('as empresas criadas pelo Cadastro entram no DP como Sem Movimento (17/12/2026)', () => {
    const novas = [{ codigo: 9616, nome: 'EMPRESA NOVA LTDA', regime: 'Simples' }, { codigo: 10, nome: 'DORNAS HAVANA LTDA', regime: 'Simples' }];
    usarEmpresasNovasNoDp(() => novas);
    try {
      // a da planilha vale antes: a 10 não entra duas vezes
      expect(clientesDoDp()).toHaveLength(CLIENTES_DO_DP.length + 1);
      expect(clienteDoDp(10)?.movimento).toBe('Folha');
      expect(clienteDoDp(9616)).toMatchObject({ nome: 'EMPRESA NOVA LTDA', enquadramento: 'Simples', movimento: 'Sem Movimento', obrigacoes: ['s1299', 'dctfweb'] });
      // entra na rotina do DP
      expect(empresasDaRotina('dp', [...EMPRESAS_COM_DP, novas[0]]).some(e => e.codigo === 9616)).toBe(true);
    } finally {
      usarEmpresasNovasNoDp(() => []);
    }
    expect(clienteDoDp(9616)).toBeNull();
  });

  it('as marcadas para sair do DP não voltam pelo Cadastro (22/12/2026)', () => {
    expect(FORA_DO_DP.size).toBe(57);
    const novas = [...FORA_DO_DP, 9616].map(codigo => ({ codigo, nome: 'EMPRESA ' + codigo, regime: 'MEI' }));
    usarEmpresasNovasNoDp(() => novas);
    try {
      expect(clientesDoDp()).toHaveLength(CLIENTES_DO_DP.length + 1);
      expect(clienteDoDp(334)).toBeNull();
      expect(clienteDoDp(523)).toBeNull();
      expect(empresasDaRotina('dp', novas).map(e => e.codigo)).toEqual([9616]);
      // nas outras rotinas continuam
      expect(empresasDaRotina('fiscal', novas)).toHaveLength(58);
    } finally {
      usarEmpresasNovasNoDp(() => []);
    }
  });
});
