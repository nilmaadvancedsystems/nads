// A relação de documentos do cadastro do nads até a tela do cliente (29/12/2026): o que o robô grava no espelho e o que a tela
// lê de lá, com as duas pontas vendo a mesma lista.
import { describe, expect, it } from 'vitest';
import { cadastroDoDocumento, cadastroVazio, conferirNaRelacao, documentoDoCadastro, gravacaoDoCadastro, ligarRelacaoNaArea, marcarExtraNaRelacao, obrigarNaRelacao, marcarNaRelacao, mudarRelacaoEmBloco, renomearNaRelacao } from '../empresas/cadastro/regras';
import type { CadastroDaEmpresa, ContaBancaria } from '../empresas/cadastro/tipos';
import { parametrosFiscaisQueValem } from '../empresas/fiscal';
import { guiaDoComprovante } from './comprovanteDaGuia';
import { competenciaDoEnvio, documentoDoEnvio } from './pendencias';
import { arquivoDaRelacao } from './chegada';
import { pedidoDaEmpresa, andamentoDaRelacao, aplicarEscolhas, documentoProprio, documentosEmBloco, ehExtraDaRelacao, escolhasDaEmpresa, opcoesDaRelacao, prefixoDaRelacao, relacaoDaEmpresa, situacaoDoItem } from './relacaoDeDocumentos';
import { lerRelacaoDoEspelho, relacaoDoCadastro, relacaoDoDocumentoDoCadastro } from './relacaoNoEspelho';

const HOJE = new Date(2026, 11, 29);
const AGORA = new Date('2026-12-29T15:00:00Z');
const SICOOB: ContaBancaria = { id: 'sicoob-0001-123456', marca: 'sicoob', nome: 'Sicoob', agencia: '0001', conta: '123456', contaContabil: '10201' };
const BB: ContaBancaria = { id: 'bb-1', marca: 'banco-do-brasil', nome: 'Banco do Brasil', conta: '777', desde: '2026-12' };
/** uma empresa de comércio que também presta serviço, fora da planilha do Fiscal */
const base = (): CadastroDaEmpresa => ({ ...cadastroVazio('EMPRESA DE TESTE', 999999), fiscal: { segmentos: ['comercio'] }, prestaServico: true });

describe('ligar o checklist na Área do Cliente', () => {
  it('vale para todas, com os bancos do cadastro ou os conhecidos; só a desligada não vai ao cliente', () => {
    expect(relacaoDoCadastro(base(), HOJE)).toMatchObject({ segmentos: ['comercio'], bancos: [] });
    expect(relacaoDoCadastro({ ...base(), bancos: [SICOOB] }, HOJE, [BB])!.bancos.map(b => b.nome)).toEqual(['Sicoob']);
    expect(relacaoDoCadastro(base(), HOJE, [BB])!.bancos.map(b => b.nome)).toEqual(['Banco do Brasil']);
    expect(relacaoDoCadastro({ ...base(), bancos: [SICOOB], relacaoNaArea: false }, HOJE)).toBeNull();
    expect(relacaoDoCadastro(null, HOJE)).toBeNull();
  });

  const desligada = (): CadastroDaEmpresa => ({ ...base(), relacaoNaArea: false });

  it('ligar de novo grava os bancos que a tela mostra e registra; quem já tinha os bancos fica com os dele', () => {
    const ligado = ligarRelacaoNaArea(desligada(), true, [SICOOB], 'Fulano', AGORA);
    expect(ligado).toMatchObject({ relacaoNaArea: true, bancos: [SICOOB] });
    expect(ligado.historico[0]).toMatchObject({ por: 'Fulano', acao: 'Relação de documentos', detalhe: 'Checklist na Área do Cliente: ligado' });
    expect(ligarRelacaoNaArea({ ...desligada(), bancos: [BB] }, true, [SICOOB], 'Fulano', AGORA).bancos).toEqual([BB]);
    // ligar a que já está ligada não muda nada
    const nova = base();
    expect(ligarRelacaoNaArea(nova, true, [SICOOB], 'Fulano', AGORA)).toBe(nova);
    expect(ligarRelacaoNaArea(ligado, true, [], 'Fulano', AGORA)).toBe(ligado);
    const desligado = ligarRelacaoNaArea(ligado, false, [], 'Fulano', AGORA);
    expect(desligado.relacaoNaArea).toBe(false);
    expect(desligado.bancos).toEqual([SICOOB]);
    expect(relacaoDoCadastro(desligado, HOJE)).toBeNull();
  });

  it('vai e volta do banco, e desligar grava o não', () => {
    const ligado = ligarRelacaoNaArea(desligada(), true, [SICOOB], 'Fulano', AGORA);
    expect(documentoDoCadastro(ligado).relacaoNaArea).toBe(true);
    expect(cadastroDoDocumento('EMPRESA DE TESTE', 999999, documentoDoCadastro(ligado)).relacaoNaArea).toBe(true);
    expect(cadastroDoDocumento('EMPRESA DE TESTE', 999999, documentoDoCadastro(desligada())).relacaoNaArea).toBe(false);
    expect(cadastroDoDocumento('X', 1, { relacaoNaArea: 'sim' }).relacaoNaArea).toBeUndefined();
    const gravar = gravacaoDoCadastro(desligada(), ligado);
    expect(gravar.campos).toMatchObject({ relacaoNaArea: true, bancos: [SICOOB] });
    expect(gravacaoDoCadastro(ligado, ligarRelacaoNaArea(ligado, false, [], 'Fulano', AGORA)).campos).toMatchObject({ relacaoNaArea: false });
  });
});

describe('do cadastro para o espelho (o que o robô grava em resumo/relacao)', () => {
  const pronto = (): CadastroDaEmpresa => ({
    ...base(), bancos: [SICOOB, BB],
    relacaoDesmarcados: ['saidas'], relacaoConferidos: ['2026-11:entradas', '2026-01:entradas', '2025-12:entradas', 'torto'],
  });

  it('sai só o que o checklist usa: nada de agência, conta contábil nem histórico', () => {
    expect(relacaoDoCadastro(pronto(), HOJE)).toEqual({
      segmentos: ['comercio'], prestaServico: true,
      bancos: [{ id: 'sicoob-0001-123456', nome: 'Sicoob', marca: 'sicoob' }, { id: 'bb-1', nome: 'Banco do Brasil', marca: 'banco-do-brasil', desde: '2026-12' }],
      desmarcados: ['saidas'],
      // o visto só dos 12 meses que o cliente escolhe (de 01/2026 a 12/2026)
      conferidos: ['2026-11:entradas', '2026-01:entradas'],
    });
  });

  it('duas contas no mesmo banco levam o número, que é o que separa uma da outra', () => {
    const duas = relacaoDoCadastro({ ...pronto(), bancos: [SICOOB, { ...SICOOB, id: 'sicoob-2', conta: '999' }] }, HOJE)!;
    expect(duas.bancos.map(b => b.conta)).toEqual(['123456', '999']);
    expect(relacaoDaEmpresa(duas, [], '2026-11').filter(i => i.id.startsWith('extrato')).map(i => i.rotulo)).toEqual(['Extrato Sicoob 123456', 'Extrato Sicoob 999']);
  });

  it('o cliente e a equipe veem a mesma lista, mês a mês', () => {
    const c = pronto();
    const noEspelho = lerRelacaoDoEspelho(JSON.parse(JSON.stringify(relacaoDoCadastro(c, HOJE))))!;
    for (const competencia of ['2026-11', '2026-12']) {
      // a conta da equipe (Tarefas › Área do Cliente › Documentos › Relação do mês)
      const daEquipe = relacaoDaEmpresa({ segmentos: parametrosFiscaisQueValem(c.codigo, c.fiscal).valores.segmentos || [], prestaServico: c.prestaServico === true, bancos: c.bancos! }, c.relacaoDesmarcados || [], competencia);
      expect(relacaoDaEmpresa(noEspelho, noEspelho.desmarcados, competencia)).toEqual(daEquipe);
    }
    // o Banco do Brasil só vale de 12/2026 em diante
    expect(relacaoDaEmpresa(noEspelho, noEspelho.desmarcados, '2026-11').map(i => i.id)).toEqual(['entradas', 'nfse', 'extrato-sicoob-0001-123456', 'comprovantes-sicoob-0001-123456', 'distribuicao']);
  });

  it('o visto da equipe e o item desmarcado voltam para o cliente', () => {
    let c = pronto();
    const antes = lerRelacaoDoEspelho(relacaoDoCadastro(c, HOJE))!;
    const itens = (r: typeof antes) => relacaoDaEmpresa(r, r.desmarcados, '2026-11');
    expect(situacaoDoItem([], 'nfse', '2026-11', antes.conferidos.includes('2026-11:nfse'))).toBe('falta');
    c = conferirNaRelacao(c, '2026-11', { id: 'nfse', rotulo: 'NFS-e emitidas' }, true, 'Fulano', AGORA);
    c = marcarNaRelacao(c, { id: 'distribuicao', rotulo: 'Distribuição de lucro' }, false, 'Fulano', AGORA);
    const depois = lerRelacaoDoEspelho(relacaoDoCadastro(c, HOJE))!;
    expect(situacaoDoItem([], 'nfse', '2026-11', depois.conferidos.includes('2026-11:nfse'))).toBe('conferido');
    expect(itens(depois).map(i => i.id)).not.toContain('distribuicao');
    expect(andamentoDaRelacao(itens(depois), [], '2026-11', depois.conferidos).feitos).toBe(2);
  });

  it('os documentos a mais vão e voltam; o que não existe fica de fora', () => {
    const c = { ...pronto(), relacaoExtras: ['cte', 'inventado'] };
    const lido = lerRelacaoDoEspelho(JSON.parse(JSON.stringify(relacaoDoDocumentoDoCadastro(999999, documentoDoCadastro(c), HOJE))))!;
    expect(lido.extras).toEqual(['cte']);
    expect(relacaoDaEmpresa(lido, lido.desmarcados, '2026-11').map(i => i.id)).toContain('cte');
  });

  it('do documento cru do banco (o que o robô lê) sai a mesma coisa', () => {
    const c = pronto();
    expect(relacaoDoDocumentoDoCadastro(999999, documentoDoCadastro(c), HOJE)).toEqual(relacaoDoCadastro(c, HOJE));
    // sem cadastro nenhum, a lista de sempre; com o Entregas, os bancos dele
    expect(relacaoDoDocumentoDoCadastro(999999, null, HOJE)).toMatchObject({ bancos: [], desmarcados: [] });
    expect(relacaoDoDocumentoDoCadastro(Number.NaN, null, HOJE)).toBeNull();
    expect(relacaoDoDocumentoDoCadastro(999999, { nome: 'X', relacaoNaArea: false }, HOJE)).toBeNull();
  });
});

describe('do espelho para a tela do cliente', () => {
  it('o torto fica de fora, e sem a lista dos bancos não há relação', () => {
    expect(lerRelacaoDoEspelho(null)).toBeNull();
    expect(lerRelacaoDoEspelho({ segmentos: ['comercio'] })).toBeNull();
    expect(lerRelacaoDoEspelho({ bancos: [] })).toBeNull();
    expect(lerRelacaoDoEspelho({
      segmentos: ['servico', 'inventado', 7], prestaServico: 'sim',
      bancos: [{ id: 'a', nome: 'Banco A', desde: '2026-13', tipo: 'poupanca', contaContabil: '10201' }, { id: 'a', nome: 'repetido' }, { nome: 'sem id' }, 'x'],
      desmarcados: ['saidas', '', 3, 'saidas'], conferidos: ['2026-11:entradas', 'torto', '2026-13:x'], historico: [{ por: 'Fulano' }],
    })).toEqual({ segmentos: ['servico'], prestaServico: false, bancos: [{ id: 'a', nome: 'Banco A', marca: 'a', tipo: 'poupanca' }], desmarcados: ['saidas'], conferidos: ['2026-11:entradas'] });
  });
});

describe('o arquivo do checklist no caminho que o robô já faz', () => {
  it('o extrato e os comprovantes baixam a pendência do mês do checklist, não a do mês do envio', () => {
    const extrato = prefixoDaRelacao('extrato-sicoob-0001-123456', '2026-10') + 'extrato.pdf';
    expect(documentoDoEnvio('extrato', extrato)).toBe('extrato');
    expect(competenciaDoEnvio('extrato', AGORA, extrato)).toBe('2026-10');
    expect(competenciaDoEnvio('comprovante', AGORA, prefixoDaRelacao('comprovantes-sicoob-0001-123456', '2026-10') + '12 arquivos.zip')).toBe('2026-10');
  });
  it('o comprovante do checklist não é tomado por comprovante de guia', () => {
    expect(guiaDoComprovante(prefixoDaRelacao('comprovantes-sicoob-0001-123456', '2026-11') + 'pix.pdf')).toBeNull();
  });
});

// 30/12/2026: "to achando falta de personalizacao nessa tela de Gestão de documentos, deixa ela configuravel" e "configuracao em bloco"
describe('a lista personalizada', () => {
  const base = () => ({ ...cadastroVazio('X', 999999), bancos: [{ id: 'sicoob-1', nome: 'Sicoob', marca: 'sicoob' }, { id: 'bb-1', nome: 'Banco do Brasil', marca: 'banco-do-brasil' }] });
  const opcoesDe = (c: ReturnType<typeof base> & { relacaoExtras?: string[]; relacaoDesmarcados?: string[] }) => opcoesDaRelacao({ segmentos: ['comercio'], bancos: c.bancos, extras: c.relacaoExtras }, c.relacaoDesmarcados || [], '2026-11');

  it('o documento próprio e o nome trocado chegam ao cliente pelo caminho do robô', () => {
    let c = marcarExtraNaRelacao(base(), documentoProprio('  Contrato / de - frete ')!, true, 'Fulano', new Date());
    c = renomearNaRelacao(c, { id: 'entradas', rotulo: 'Notas de entrada' }, 'Notas de compra', 'Fulano', new Date());
    expect(c.relacaoExtras).toEqual(['proprio-Contrato de frete']);
    const lido = lerRelacaoDoEspelho(JSON.parse(JSON.stringify(relacaoDoDocumentoDoCadastro(999999, documentoDoCadastro(c), new Date(2026, 11, 30)))))!;
    const itens = relacaoDaEmpresa(lido, lido.desmarcados, '2026-11');
    expect(itens.find(i => i.id === 'entradas')).toMatchObject({ rotulo: 'Notas de compra', curto: 'Notas de compra' });
    expect(itens.at(-1)).toMatchObject({ id: 'proprio-Contrato de frete', rotulo: 'Contrato de frete', grupo: { nome: 'Outros documentos' } });
    // e o arquivo volta para a equipe com o nome dele
    const nome = prefixoDaRelacao('proprio-Contrato de frete', '2026-11') + 'nota - 1.pdf';
    expect(arquivoDaRelacao(nome)).toMatchObject({ item: 'proprio-Contrato de frete', documento: 'Contrato de frete', banco: '', arquivo: 'nota - 1.pdf' });
    // vazio volta ao nome de sempre
    expect(renomearNaRelacao(c, { id: 'entradas', rotulo: 'x' }, '', 'Fulano', new Date()).relacaoNomes).toEqual([]);
  });

  it('nome sem nada que preste não vira documento, e o torto do banco fica de fora', () => {
    expect(documentoProprio(' / - ')).toBeNull();
    expect(ehExtraDaRelacao('proprio-')).toBe(false);
    expect(ehExtraDaRelacao('proprio-a - b')).toBe(false);
    expect(ehExtraDaRelacao('proprio-CT-e avulso')).toBe(true);
  });

  it('em bloco: o Extrato é o de todos os bancos, e o que não foi escolhido fica como está', () => {
    const c = { ...base(), relacaoDesmarcados: ['saidas'], relacaoExtras: ['agua'] };
    const r = aplicarEscolhas(opcoesDe(c), { desmarcados: c.relacaoDesmarcados, extras: c.relacaoExtras }, { extrato: 'nao', energia: 'opcional', 'proprio-Frete': 'opcional' });
    expect(r).toEqual({ desmarcados: ['saidas', 'extrato-sicoob-1', 'extrato-bb-1'], extras: ['agua', 'energia', 'proprio-Frete'], obrigatorios: [] });
    const d = mudarRelacaoEmBloco(c, r, 'Fulano', new Date(), 'Em bloco');
    expect(d.historico.length).toBe(1);
    // de novo não muda nada, e desfazer volta ao que era
    expect(mudarRelacaoEmBloco(d, r, 'Fulano', new Date(), 'x')).toBe(d);
    expect(mudarRelacaoEmBloco(d, { ligada: true, desmarcados: ['saidas'], extras: ['agua'] }, 'Fulano', new Date(), 'Desfez')).toMatchObject({ relacaoDesmarcados: ['saidas'], relacaoExtras: ['agua'] });
  });

  it('começar igual a uma empresa leva a lista dela na língua do bloco', () => {
    const c = { ...base(), relacaoDesmarcados: ['saidas', 'extrato-bb-1'], relacaoExtras: ['proprio-Frete'] };
    const e = escolhasDaEmpresa(opcoesDe(c), documentosEmBloco(c.relacaoExtras));
    expect(e).toMatchObject({ entradas: 'opcional', saidas: 'nao', extrato: 'opcional', comprovantes: 'opcional', distribuicao: 'opcional', energia: 'nao', 'proprio-Frete': 'opcional' });
  });

  // 30/12/2026: "o enviar para contabilidade e somente se o cliente ja tiver upado os obrigatorios"
  it('o obrigatório chega ao cliente, e o que deixa de ser pedido deixa de ser obrigatório', () => {
    let c = obrigarNaRelacao(base(), { id: 'extrato-bb-1', rotulo: 'Extrato' }, true, 'Fulano', AGORA);
    c = obrigarNaRelacao(c, { id: 'saidas', rotulo: 'Saída' }, true, 'Fulano', AGORA);
    const itens = () => { const r = lerRelacaoDoEspelho(JSON.parse(JSON.stringify(relacaoDoDocumentoDoCadastro(999999, documentoDoCadastro(c), AGORA))))!; return relacaoDaEmpresa(r, r.desmarcados, '2026-11').filter(i => i.obrigatorio).map(i => i.id); };
    expect(itens()).toEqual(['saidas', 'extrato-bb-1']);
    c = marcarNaRelacao(c, { id: 'saidas', rotulo: 'Saída' }, false, 'Fulano', AGORA);
    expect(itens()).toEqual(['extrato-bb-1']);
    c = marcarNaRelacao(c, { id: 'saidas', rotulo: 'Saída' }, true, 'Fulano', AGORA);
    expect(itens()).toEqual(['extrato-bb-1']);
  });

  it('em bloco, o obrigatório vale em todos os bancos, e a tela sabe quando cada um está de um jeito', () => {
    const c = { ...base(), relacaoObrigatorios: ['extrato-bb-1'] };
    const opcoes = opcoesDaRelacao({ segmentos: ['comercio'], bancos: c.bancos, obrigatorios: c.relacaoObrigatorios }, [], '2026-11');
    expect(['extrato', 'comprovantes', 'nfse', 'agua'].map(d => pedidoDaEmpresa(opcoes, d))).toEqual(['varia', 'opcional', null, 'nao']);
    const r = aplicarEscolhas(opcoes, { desmarcados: [], extras: [], obrigatorios: c.relacaoObrigatorios }, { extrato: 'obrigatorio', agua: 'obrigatorio' });
    expect(r).toEqual({ desmarcados: [], extras: ['agua'], obrigatorios: ['extrato-sicoob-1', 'extrato-bb-1', 'agua'] });
    expect(aplicarEscolhas(opcoes, r, { extrato: 'opcional', agua: 'nao' })).toEqual({ desmarcados: [], extras: [], obrigatorios: [] });
  });
});
