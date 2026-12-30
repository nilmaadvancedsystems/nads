import { describe, expect, it } from 'vitest';
import {
  arquivoDaDistribuicao, arquivoDaRelacao, deixariaVistaSemODp, detalheDoArquivoDaRelacao, ehRecalculo, especiaisDoMes, etapaNoCliente, foraDaRelacaoDoMes, guiasDoRecalculo, lotesDaRelacao,
  nomeDoPacote, pedidoEmCampos, prefixoDaRelacao, tituloDoArquivoDaRelacao,
} from './index';

describe('o arquivo da relação lido pelo nome (29/12/2026)', () => {
  it('o mês, o documento e o banco saem do começo do nome', () => {
    const a = arquivoDaRelacao(prefixoDaRelacao('extrato-sicoob', '2026-11') + 'extrato novembro.pdf')!;
    expect(a).toMatchObject({ competencia: '2026-11', item: 'extrato-sicoob', documento: 'Extrato', banco: 'sicoob', arquivo: 'extrato novembro.pdf', pacote: null, distribuicao: null });
    expect(tituloDoArquivoDaRelacao(a, 'Sicoob')).toBe('Extrato Sicoob de 11/2026');
    expect(detalheDoArquivoDaRelacao(a)).toBe('extrato novembro.pdf');
    expect(arquivoDaRelacao(prefixoDaRelacao('entradas', '2026-11') + 'nota - de compra.xml')).toMatchObject({ documento: 'Notas de entrada', banco: '', arquivo: 'nota - de compra.xml' });
    expect(arquivoDaRelacao(prefixoDaRelacao('energia', '2026-11') + 'conta.pdf')).toMatchObject({ documento: 'Energia elétrica', banco: '' });
    expect(arquivoDaRelacao(prefixoDaRelacao('comprovantes', '2026-11') + 'pix.pdf')).toMatchObject({ documento: 'Comprovantes', banco: '' });
  });
  it('o que não veio pelo Enviar documentos não é da relação', () => {
    expect(arquivoDaRelacao('extrato-sicoob-setembro.pdf')).toBeNull();
    expect(arquivoDaRelacao('Relação 11-2026 qualquer - x.pdf')).toBeNull();
    expect(arquivoDaRelacao('Relação de sócios - 2026.pdf')).toBeNull();
  });
  it('o pacote do envio em massa diz quantos arquivos e qual parte', () => {
    const a = arquivoDaRelacao(prefixoDaRelacao('saidas', '2026-11') + nomeDoPacote(10000, 3, 12))!;
    expect(a.pacote).toEqual({ total: 10000, parte: 3, partes: 12 });
    expect(detalheDoArquivoDaRelacao(a)).toBe('10.000 arquivos num pacote, parte 3 de 12');
    const um = arquivoDaRelacao(prefixoDaRelacao('nfse', '2026-11') + nomeDoPacote(40, 1, 1))!;
    expect(detalheDoArquivoDaRelacao(um)).toBe('40 arquivos num pacote');
  });
  it('a distribuição de lucro se lê sem abrir o PDF: a data, o valor e o banco, ou que não teve', () => {
    const teve = arquivoDaRelacao(arquivoDaDistribuicao([{ data: '2026-11-24', valor: 15000, banco: 'Sicoob' }], false, '2026-11').nome)!;
    expect(teve.distribuicao).toEqual({ naoTeve: false, resumo: '24/11/2026 - R$ 15.000,00 - Sicoob' });
    expect(tituloDoArquivoDaRelacao(teve)).toBe('Distribuição de lucro de 11/2026');
    const nao = arquivoDaRelacao(arquivoDaDistribuicao([], true, '2026-11').nome)!;
    expect(nao.distribuicao).toEqual({ naoTeve: true, resumo: 'Não teve distribuição no mês' });
    expect(detalheDoArquivoDaRelacao(nao)).toBe('Não teve distribuição no mês');
  });
  it('os arquivos do mês viram um lote por empresa, com as partes do pacote contando uma vez', () => {
    const r = (id: string, codigo: number, nome: string, recebidoEm: string) => ({ id, codigo, empresa: 'E' + codigo, nome, recebidoEm });
    const { lotes, soltos } = lotesDaRelacao([
      r('a', 1, prefixoDaRelacao('entradas', '2026-11') + 'n1.xml', '2026-12-02T10:00:00Z'),
      r('b', 1, prefixoDaRelacao('saidas', '2026-11') + nomeDoPacote(300, 1, 2), '2026-12-01T10:00:00Z'),
      r('c', 1, prefixoDaRelacao('saidas', '2026-11') + nomeDoPacote(300, 2, 2), '2026-12-01T10:01:00Z'),
      r('d', 1, prefixoDaRelacao('extrato-bb', '2026-11') + 'e.pdf', '2026-12-03T10:00:00Z'),
      r('e', 1, prefixoDaRelacao('entradas', '2026-10') + 'velha.xml', '2026-11-03T10:00:00Z'),
      r('f', 2, prefixoDaRelacao('entradas', '2026-11') + 'n.xml', '2026-12-03T10:00:00Z'),
      r('g', 1, 'Comprovante DAS.pdf', '2026-12-03T10:00:00Z'),
    ], (_, id) => (id === 'bb' ? 'Banco do Brasil' : ''));
    expect(soltos.map(x => x.id)).toEqual(['g']);
    expect(lotes.map(l => [l.id, l.quantos, l.desde])).toEqual([
      ['relacao:1:2026-11', 3, '2026-12-01T10:00:00Z'], ['relacao:1:2026-10', 1, '2026-11-03T10:00:00Z'], ['relacao:2:2026-11', 1, '2026-12-03T10:00:00Z'],
    ]);
    expect(lotes[0].documentos).toEqual(['Notas de entrada', 'Notas de saída', 'Extrato Banco do Brasil']);
    expect(lotes[0].ids).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('o texto do pedido lido de volta (29/12/2026)', () => {
  it('o pedido do RH em campos; a frase escrita à mão continua texto', () => {
    const p = pedidoEmCampos('Férias: Maria a partir de 05/01/2027\nFuncionário: Maria\nInício: 05/01/2027\nDias: 30 dias\nAdiantar metade do 13º: Não\nPode ser antes, se der. Obrigado: ela viaja.');
    expect(p.titulo).toBe('Férias: Maria a partir de 05/01/2027');
    expect(p.campos).toEqual([
      { rotulo: 'Funcionário', valor: 'Maria' }, { rotulo: 'Início', valor: '05/01/2027' }, { rotulo: 'Dias', valor: '30 dias' }, { rotulo: 'Adiantar metade do 13º', valor: 'Não' },
    ]);
    expect(p.resto).toBe('Pode ser antes, se der. Obrigado: ela viaja.');
    expect(pedidoEmCampos('Preciso da certidão negativa federal.').campos).toEqual([]);
  });
  it('o recálculo guia a guia', () => {
    const texto = 'Recalcular guias\n\nSimples Nacional (DAS), competência 10/2026, R$ 1.284,37, para pagar em 05/01/2027\nFGTS, competência 11/2026, R$ 917,42, para pagar em 06/01/2027';
    expect(guiasDoRecalculo(texto)).toEqual([
      { imposto: 'Simples Nacional (DAS)', competencia: '10/2026', valor: 'R$ 1.284,37', pagarEm: '05/01/2027' },
      { imposto: 'FGTS', competencia: '11/2026', valor: 'R$ 917,42', pagarEm: '06/01/2027' },
    ]);
    expect(ehRecalculo({ tipo: 'documento', titulo: 'Recalcular guias' })).toBe(true);
    expect(ehRecalculo({ tipo: 'documento', titulo: 'Recalcular guia' })).toBe(true);
    expect(ehRecalculo({ tipo: 'documento', titulo: 'Certidão negativa federal' })).toBe(false);
    expect(ehRecalculo({ tipo: 'duvida', titulo: 'Recalcular guia' })).toBe(false);
    expect(guiasDoRecalculo('Recalcular guia\n\nescrevi de outro jeito')).toEqual([]);
  });
});

describe('o ponto em que o cliente vê o pedido do RH (29/12/2026: "se foi atendida ou vista pelo dp")', () => {
  const pedido = (situacao: 'aberto' | 'em andamento' | 'respondido' | 'concluido', passos: Record<string, string> = {}, de: string[] = ['cliente']) =>
    ({ tipo: 'ferias', situacao, passos, mensagens: de.map(d => ({ de: d })) });
  it('enviada até alguém marcar um passo, responder ou mudar a situação; atendida ao concluir', () => {
    expect(etapaNoCliente(pedido('aberto'))).toBe(0);
    expect(etapaNoCliente(pedido('aberto', { 'Pedido recebido': '2026-12-29T10:00:00Z' }))).toBe(1);
    expect(etapaNoCliente(pedido('aberto', {}, ['cliente', 'escritorio']))).toBe(1);
    expect(etapaNoCliente(pedido('em andamento'))).toBe(1);
    expect(etapaNoCliente(pedido('concluido'))).toBe(2);
    expect(etapaNoCliente({ ...pedido('aberto'), tipo: 'duvida' })).toBeNull();
  });
  it('quem não é do DP é avisado antes de fazer o cliente ler "Vista pelo DP"', () => {
    expect(deixariaVistaSemODp(pedido('aberto'), false)).toBe(true);
    expect(deixariaVistaSemODp(pedido('aberto'), true)).toBe(false);
    expect(deixariaVistaSemODp(pedido('em andamento'), false)).toBe(false);
  });
});

describe('o que chegou e a relação não pede mais', () => {
  it('o arquivo de um banco que saiu do cadastro continua aparecendo no mês dele', () => {
    const envios = [
      { nome: prefixoDaRelacao('extrato-bb', '2026-11') + 'extrato.pdf', recebidoEm: '2026-12-02T10:00:00Z' },
      { nome: prefixoDaRelacao('extrato-bb', '2026-11') + 'extrato de novo.pdf', recebidoEm: '2026-12-03T10:00:00Z' },
      { nome: prefixoDaRelacao('entradas', '2026-11') + 'notas.xml', recebidoEm: '2026-12-02T10:00:00Z' },
      { nome: prefixoDaRelacao('extrato-bb', '2026-10') + 'outubro.pdf', recebidoEm: '2026-11-02T10:00:00Z' },
      { nome: 'contrato.pdf', recebidoEm: '2026-12-02T10:00:00Z' },
    ];
    const fora = foraDaRelacaoDoMes(envios, [{ id: 'entradas' }, { id: 'saidas' }], '2026-11');
    expect(fora).toHaveLength(1);
    expect(fora[0].item).toEqual({ id: 'extrato-bb', rotulo: 'Extrato (bb), fora da relação' });
    expect(fora[0].arquivos.map(a => a.nome.split(' - ')[1])).toEqual(['extrato de novo.pdf', 'extrato.pdf']);
    expect(foraDaRelacaoDoMes(envios, [{ id: 'entradas' }, { id: 'extrato-bb' }], '2026-11')).toEqual([]);
  });
});

describe('as situações especiais (29/12/2026: opcionais, para todas as empresas)', () => {
  const envio = (item: string, arquivo: string, recebidoEm = '2026-12-02T10:00:00Z', mes = '2026-11') => ({ id: item + arquivo, codigo: 462, empresa: 'X', nome: prefixoDaRelacao(item, mes) + arquivo, recebidoEm });
  it('o arquivo diz a situação, e o id com hífen não vira banco', () => {
    const a = arquivoDaRelacao(prefixoDaRelacao('conta-nova', '2026-11') + 'contrato.pdf')!;
    expect(a).toMatchObject({ item: 'conta-nova', documento: 'Abertura de conta bancária', banco: '', arquivo: 'contrato.pdf', especial: true });
    expect(tituloDoArquivoDaRelacao(a)).toBe('Abertura de conta bancária de 11/2026');
    expect(detalheDoArquivoDaRelacao(a)).toBe('contrato.pdf');
    expect(arquivoDaRelacao(prefixoDaRelacao('extrato-sicoob', '2026-11') + 'e.pdf')).toMatchObject({ especial: false, banco: 'sicoob' });
  });
  it('na relação do mês entram só as que têm arquivo, sem virar "fora da relação"', () => {
    const envios = [envio('veiculos', 'crlv.pdf'), envio('veiculos', 'nota.pdf', '2026-12-03T10:00:00Z'), envio('socios', 'alteracao.pdf', '2026-11-02T10:00:00Z', '2026-10'), envio('entradas', 'n.xml')];
    const doMes = especiaisDoMes(envios, '2026-11');
    expect(doMes.map(e => [e.item.id, e.item.rotulo, e.arquivos.map(a => a.nome.split(' - ')[1])])).toEqual([['veiculos', 'Compra ou venda de veículo', ['nota.pdf', 'crlv.pdf']]]);
    expect(especiaisDoMes(envios, '2026-09')).toEqual([]);
    expect(foraDaRelacaoDoMes(envios, [{ id: 'entradas' }], '2026-11')).toEqual([]);
  });
  it('no Hoje entram no lote do mês com o nome da situação', () => {
    const { lotes } = lotesDaRelacao([envio('veiculos', 'crlv.pdf'), envio('conta-nova', 'contrato.pdf'), envio('entradas', 'n.xml')]);
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toMatchObject({ quantos: 3, documentos: ['Compra ou venda de veículo', 'Abertura de conta bancária', 'Notas de entrada'] });
  });
});
