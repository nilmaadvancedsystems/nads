// As regras da Área do Cliente por setor: de quem é cada pedido e cada arquivo, a vez, a espera, o mês da empresa e os
// documentos do DP. Os dados de teste da tela também passam por aqui: o cenário movimentado tem de encher os dois setores
// e o "nada a fazer" tem de deixar as duas filas vazias.
import { describe, expect, it } from 'vitest';
import { areaCliente as ac } from '@nads/core';
import type { ChamadoNaEquipe, RecebidoDoCliente } from '../../../dados/areaCliente';
import { TEXTO_DO_CANCELAMENTO } from '../../../../cliente/dados/pedidosFeitos';
import { dadosDeTeste } from './dadosDeTeste';
import {
  aFazer, canceladoPeloCliente, diasDesde, dpDaEmpresa, envioAvisado, filaDoSetor, guiasDoSetor, linhaDoPedido, mesAnterior, mesDaEmpresa, noFiltroDoMes, setorDaPessoa, setorDoImposto, setorDoRecebido, setoresDoPedido, tipoDoPedido, tomDaEspera, vezDoPedido, type RelacaoDaEmpresa, planilhao, casaDoPlanilhao, linhaNoFiltro, setorDoDocumento, setoresDaVisao,
} from './regras';

const AGORA = new Date('2026-12-30T12:00:00-03:00');
const ha = (dias: number) => new Date(AGORA.getTime() - dias * 864e5).toISOString();

function chamado(tipo: ac.TipoDeChamado, texto: string, mais: Partial<ChamadoNaEquipe> = {}): ChamadoNaEquipe {
  return { id: 'c1', token: 't', codigos: [462], empresa: 'EMPRESA TESTE', tipo, titulo: ac.tituloDoChamado(tipo, texto), situacao: 'aberto',
    mensagens: [{ de: 'cliente', autor: '', texto, em: ha(2) }], criadoEm: ha(2), atualizadoEm: ha(2), avaliacao: null, passos: {}, ...mais };
}
const recebido = (nome: string, mais: Partial<RecebidoDoCliente> = {}): RecebidoDoCliente =>
  ({ id: nome, token: 't', codigo: 462, empresa: 'EMPRESA TESTE', nome, tipo: 'outro', tamanho: 1000, pastaDrive: '', arquivoDrive: nome, recebidoEm: ha(1), guia: '', ...mais });

const RECALCULO = 'Recalcular guias\n\nFGTS, competência 11/2026, R$ 964,32, para pagar em 05/01/2027\nDAS, competência 11/2026, R$ 2.317,80, para pagar em 05/01/2027';
const ADMISSAO = 'Admissão: Maria Souza (Vendedora)\n\nNome completo: Maria Souza\nCargo: Vendedora\nInício: 05/01/2027';

describe('o setor', () => {
  it('a pessoa do DP abre no DP; o Fiscal, o Contábil e quem não tem setor, no Fiscal e Contábil', () => {
    expect(setorDaPessoa('dp')).toBe('dp');
    expect(setorDaPessoa('fiscal')).toBe('fiscal');
    expect(setorDaPessoa('contabil')).toBe('fiscal');
    expect(setorDaPessoa(null)).toBe('fiscal');
    expect(setorDaPessoa('contabil', true)).toBe('contabil');
    expect(setoresDaVisao('fiscal', false)).toEqual(['fiscal', 'contabil']);
    expect(setoresDaVisao('fiscal', true)).toEqual(['fiscal']);
  });

  it('FGTS, INSS e as guias da folha são do DP; o resto é do Fiscal', () => {
    for (const g of ['FGTS', 'INSS', 'DARF INSS (DCTFWeb)', 'GPS', 'GRRF', 'eSocial']) expect(setorDoImposto(g), g).toBe('dp');
    for (const g of ['DAS', 'DAS (Simples Nacional)', 'ICMS', 'DARF IRPJ', 'ISS', 'DAE', 'Honorários']) expect(setorDoImposto(g), g).toBe('fiscal');
  });

  it('o pedido do RH é do DP; o recálculo vai pelo imposto e o misto aparece nos dois', () => {
    expect(setoresDoPedido(chamado('admissao', ADMISSAO))).toEqual(['dp']);
    expect(setoresDoPedido(chamado('ferias', 'Férias: João a partir de 10/01/2027'))).toEqual(['dp']);
    expect(setoresDoPedido(chamado('documento', RECALCULO))).toEqual(['dp', 'fiscal']);
    expect(setoresDoPedido(chamado('documento', 'Recalcular guia\n\nDAS, competência 11/2026, R$ 10,00, para pagar em 05/01/2027'))).toEqual(['fiscal']);
    expect(guiasDoSetor(chamado('documento', RECALCULO), 'dp').map(g => g.imposto)).toEqual(['FGTS']);
    expect(guiasDoSetor(chamado('documento', RECALCULO), 'fiscal').map(g => g.imposto)).toEqual(['DAS']);
  });

  it('o pedido solto vai pelo assunto; sem dizer, fica com o Fiscal', () => {
    expect(setoresDoPedido(chamado('duvida', 'O holerite do João veio com desconto errado'))).toEqual(['dp']);
    expect(setoresDoPedido(chamado('duvida', 'Preciso do balancete para o banco'))).toEqual(['contabil']);
    expect(setoresDoPedido(chamado('outro', 'Bom dia'))).toEqual(['fiscal']);
  });

  it('o aviso "Enviar para a contabilidade" é lido e é de quem confere os documentos dele', () => {
    const c = chamado('documento', 'Documentos de 11/2026 enviados\n\nNotas de entrada: 3 arquivos\nExtrato Sicoob: 1 arquivo');
    expect(tipoDoPedido(c)).toBe('envio');
    expect(envioAvisado(c)).toEqual({ competencia: '2026-11', documentos: [{ nome: 'Notas de entrada', arquivos: 3 }, { nome: 'Extrato Sicoob', arquivos: 1 }] });
    expect(setoresDoPedido(c)).toEqual(['contabil', 'fiscal']);
    expect(envioAvisado(chamado('documento', 'Preciso de um documento'))).toBeNull();
  });

  it('o arquivo do Enviar documentos segue as pastas do Drive (o banco, Contábil; as notas, Fiscal); o comprovante vai pelo imposto', () => {
    expect(setorDoRecebido(recebido('Relação 11-2026 extrato-sicoob - extrato.pdf'))).toBe('contabil');
    expect(setorDoRecebido(recebido('Relação 11-2026 comprovantes-sicoob - c.pdf'))).toBe('contabil');
    expect(setorDoRecebido(recebido('Relação 11-2026 entradas - a.xml'))).toBe('fiscal');
    expect(setorDoRecebido(recebido('comprovante.pdf', { guia: 'Comprovante do FGTS 11/2026' }))).toBe('dp');
    expect(setorDoRecebido(recebido('comprovante.pdf', { guia: 'Comprovante do DAS 11/2026' }))).toBe('fiscal');
    expect(setorDoRecebido(recebido('atestado_medico_joao.pdf'))).toBe('dp');
    expect(setorDoRecebido(recebido('contrato de locacao.pdf'))).toBe('contabil');
  });
});

describe('a vez e a espera', () => {
  it('aberto espera a equipe; depois vale quem falou por último; concluído sai', () => {
    expect(vezDoPedido(chamado('duvida', 'Oi'))).toBe('equipe');
    const respondido = chamado('duvida', 'Oi', { situacao: 'respondido', mensagens: [{ de: 'cliente', autor: '', texto: 'Oi', em: ha(2) }, { de: 'escritorio', autor: 'Ana', texto: 'Olá', em: ha(1) }] });
    expect(vezDoPedido(respondido)).toBe('cliente');
    expect(vezDoPedido({ ...respondido, mensagens: [...respondido.mensagens, { de: 'cliente', autor: '', texto: 'E agora?', em: ha(0) }] })).toBe('equipe');
    expect(vezDoPedido({ ...respondido, situacao: 'concluido' })).toBeNull();
  });

  it('a equipe atrasa com três dias; o cliente, com sete', () => {
    expect([0, 1, 3].map(d => tomDaEspera('equipe', d))).toEqual(['ok', 'atencao', 'atrasado']);
    expect([2, 3, 7].map(d => tomDaEspera('cliente', d))).toEqual(['ok', 'atencao', 'atrasado']);
    expect(diasDesde(ha(4), AGORA)).toBe(4);
  });

  it('o pedido cancelado pelo cliente volta para a equipe só para concluir', () => {
    const c = chamado('ferias', 'Férias: João a partir de 10/01/2027\n\nFuncionário: João\nInício: 10/01/2027\nDias: 10', {
      situacao: 'respondido', mensagens: [{ de: 'cliente', autor: '', texto: 'Férias: João', em: ha(3) }, { de: 'escritorio', autor: 'Ana', texto: 'Ok', em: ha(2) }, { de: 'cliente', autor: '', texto: TEXTO_DO_CANCELAMENTO, em: ha(1) }] });
    expect(canceladoPeloCliente(c)).toBe(true);
    const l = linhaDoPedido(c, 'dp', AGORA);
    expect(l.vez).toBe('equipe');
    expect(l.proximo).toBe('Concluir: o cliente cancelou');
  });
});

describe('a linha do pedido', () => {
  it('a admissão diz quem é, o cargo, quando começa e o que o cliente está vendo', () => {
    const l = linhaDoPedido(chamado('admissao', ADMISSAO), 'dp', AGORA);
    expect(l).toMatchObject({ oQue: 'Admissão', titulo: 'Maria Souza', detalhe: 'Vendedora · começa em 05/01/2027', noCliente: 'Enviada', proximo: 'Abrir o pedido', dias: 2, tom: 'atencao' });
  });

  it('com o primeiro passo marcado o cliente lê "Vista pelo DP" e o próximo passo é o seguinte', () => {
    const [recebido1, conferidos] = ac.passosDoTipo('admissao');
    const l = linhaDoPedido(chamado('admissao', ADMISSAO, { situacao: 'em andamento', passos: { [recebido1]: ha(1) } }), 'dp', AGORA);
    expect(l.noCliente).toBe('Vista pelo DP');
    expect(l.proximo).toBe(conferidos);
  });

  it('o recálculo misto mostra em cada setor só as guias dele', () => {
    expect(linhaDoPedido(chamado('documento', RECALCULO), 'dp', AGORA)).toMatchObject({ titulo: 'FGTS 11/2026', detalhe: 'R$ 964,32 · pagar em 05/01/2027' });
    expect(linhaDoPedido(chamado('documento', RECALCULO), 'fiscal', AGORA)).toMatchObject({ titulo: 'DAS 11/2026', proximo: 'Recalcular e mandar a guia nova' });
  });

  it('a espera conta da primeira fala de quem está esperando', () => {
    const c = chamado('duvida', 'Oi', { situacao: 'respondido', mensagens: [
      { de: 'cliente', autor: '', texto: 'Oi', em: ha(6) }, { de: 'escritorio', autor: 'Ana', texto: 'Olá', em: ha(5) },
      { de: 'cliente', autor: '', texto: 'Preciso de ajuda', em: ha(4) }, { de: 'cliente', autor: '', texto: 'Alguém?', em: ha(1) }] });
    expect(linhaDoPedido(c, 'fiscal', AGORA)).toMatchObject({ vez: 'equipe', dias: 4, tom: 'atrasado', proximo: 'Responder ao cliente' });
  });
});

describe('a fila do setor', () => {
  it('junta os arquivos do mês numa linha por empresa e leva o aviso do cliente junto', () => {
    const aviso = chamado('documento', 'Documentos de 11/2026 enviados\n\nNotas de entrada: 2 arquivos', { id: 'aviso' });
    const recebidos = [recebido('Relação 11-2026 entradas - a.xml'), recebido('Relação 11-2026 entradas - b.xml'), recebido('Relação 11-2026 saidas - s.zip', { aprovado: { por: 'Ana', em: ha(0) } }), recebido('solto.pdf')];
    const f = filaDoSetor({ setor: 'fiscal', chamados: [aviso], recebidos, agora: AGORA });
    expect(f.pedidos).toEqual([]);
    expect(f.meses).toHaveLength(1);
    expect(f.meses[0]).toMatchObject({ codigo: 462, competencia: '2026-11', paraConferir: 2, documentos: ['Notas de entrada'], avisoId: 'aviso' });
    expect(f.arquivos.map(a => a.nome)).toEqual(['solto.pdf']);
    expect(aFazer(f)).toBe(2);
  });

  it('com dois avisos do mesmo mês a linha abre o mais novo, em qualquer ordem da lista, e guarda os dois', () => {
    const texto = (n: number) => 'Documentos de 11/2026 enviados\n\nNotas de entrada: ' + n + ' arquivos';
    const velho = chamado('documento', texto(2), { id: 'velho', criadoEm: ha(2) }), novo = chamado('documento', texto(5), { id: 'novo', criadoEm: ha(1) });
    for (const recebidos of [[], [recebido('Relação 11-2026 entradas - a.xml')]]) for (const chamados of [[novo, velho], [velho, novo]]) {
      const f = filaDoSetor({ setor: 'fiscal', chamados, recebidos, agora: AGORA });
      expect(f.meses).toHaveLength(1);
      expect(f.meses[0]).toMatchObject({ avisoId: 'novo', avisoIds: ['novo', 'velho'] });
    }
  });

  it('o documento que a equipe já conferiu no cadastro sai da fila; o aviso sem arquivo continua como linha do mês', () => {
    const aviso = chamado('documento', 'Documentos de 11/2026 enviados\n\nNotas de entrada: 1 arquivo', { id: 'aviso' });
    const f = filaDoSetor({ setor: 'fiscal', chamados: [aviso], recebidos: [recebido('Relação 11-2026 entradas - a.xml')], agora: AGORA, conferido: () => true });
    expect(f.meses).toHaveLength(1);
    expect(f.meses[0]).toMatchObject({ paraConferir: 0, avisoId: 'aviso' });
  });

  it('o DP não vê o que é do Fiscal e o contrário', () => {
    const chamados = [chamado('admissao', ADMISSAO, { id: 'a' }), chamado('documento', 'Recalcular guia\n\nICMS, competência 11/2026, R$ 10,00, para pagar em 05/01/2027', { id: 'r' })];
    const recebidos = [recebido('c.pdf', { guia: 'Comprovante do FGTS 11/2026' }), recebido('Relação 11-2026 entradas - a.xml')];
    const dp = filaDoSetor({ setor: 'dp', chamados, recebidos, agora: AGORA }), fiscal = filaDoSetor({ setor: 'fiscal', chamados, recebidos, agora: AGORA });
    expect(dp.pedidos.map(p => p.id)).toEqual(['a']);
    expect(dp.meses).toEqual([]);
    expect(dp.arquivos.map(a => a.nome)).toEqual(['c.pdf']);
    expect(fiscal.pedidos.map(p => p.id)).toEqual(['r']);
    expect(fiscal.arquivos).toEqual([]);
    expect(fiscal.meses).toHaveLength(1);
  });

  it('o arquivo solto com mais de 30 dias sai da fila', () => {
    const f = filaDoSetor({ setor: 'fiscal', chamados: [], recebidos: [recebido('velho.pdf', { recebidoEm: ha(40) })], agora: AGORA });
    expect(f.arquivos).toEqual([]);
  });
});

describe('o mês da empresa', () => {
  const rel: RelacaoDaEmpresa = { ligada: true, empresa: { segmentos: ['comercio'], bancos: [{ id: 'sicoob', nome: 'Sicoob' }] }, desmarcados: [], conferidos: [] };
  const e = { codigo: 462, nome: 'EMPRESA TESTE' };

  it('conta o que chegou, o que falta e o que foi conferido', () => {
    const recebidos = [recebido('Relação 11-2026 entradas - a.xml'), recebido('Relação 11-2026 saidas - s.zip', { aprovado: { por: 'Ana', em: ha(0) } }),
      recebido('Relação 11-2026 extrato-sicoob - e.pdf', { recusa: { motivo: 'É de outro mês', por: 'Ana', em: ha(0) } })];
    const m = mesDaEmpresa(e, rel, recebidos, '2026-11');
    expect(m.itens.map(i => i.item.id)).toEqual(['entradas', 'saidas', 'extrato-sicoob', 'comprovantes-sicoob', 'distribuicao']);
    expect(m.itens.map(i => i.situacao)).toEqual(['enviado', 'conferido', 'recusado', 'falta', 'falta']);
    expect(m).toMatchObject({ conferidos: 1, paraConferir: 1, faltam: 3, completa: false, resumo: '1 para conferir · faltam 3' });
    expect(noFiltroDoMes(m, 'conferir')).toBe(true);
    expect(noFiltroDoMes(m, 'completas')).toBe(false);
  });

  it('um arquivo aprovado não esconde os outros do mesmo documento que ainda esperam', () => {
    const aprovado = { aprovado: { por: 'Ana', em: ha(0) } };
    const recebidos = [recebido('Relação 11-2026 entradas - a.xml', aprovado), recebido('Relação 11-2026 entradas - b.xml'), recebido('Relação 11-2026 entradas - c.xml')];
    const m = mesDaEmpresa(e, rel, recebidos, '2026-11');
    expect(m.itens[0]).toMatchObject({ situacao: 'enviado', peloArquivo: false });
    expect(noFiltroDoMes(m, 'conferir')).toBe(true);
    // o visto da equipe no item vale para todos; e com todos aprovados o documento está conferido
    expect(mesDaEmpresa(e, { ...rel, conferidos: ['2026-11:entradas'] }, recebidos, '2026-11').itens[0].situacao).toBe('conferido');
    expect(mesDaEmpresa(e, rel, recebidos.map(r => ({ ...r, ...aprovado })), '2026-11').itens[0]).toMatchObject({ situacao: 'conferido', peloArquivo: true });
  });

  it('o visto da equipe confere sem arquivo, e com tudo conferido o mês fica completo', () => {
    const m = mesDaEmpresa(e, { ...rel, conferidos: ['entradas', 'saidas', 'extrato-sicoob', 'comprovantes-sicoob', 'distribuicao'].map(i => '2026-11:' + i) }, [], '2026-11');
    expect(m).toMatchObject({ completa: true, resumo: 'Tudo conferido', paraConferir: 0, faltam: 0 });
  });

  it('com o checklist desligado não conta "falta"', () => {
    const m = mesDaEmpresa(e, { ...rel, ligada: false }, [], '2026-11');
    expect(m.resumo).toBe('Checklist desligado');
    expect(noFiltroDoMes(m, 'faltando')).toBe(false);
  });

  it('a situação especial que o cliente mandou vira uma linha a mais', () => {
    const m = mesDaEmpresa(e, rel, [recebido('Relação 11-2026 veiculos - nota.pdf')], '2026-11');
    expect(m.itens[m.itens.length - 1]).toMatchObject({ item: { id: 'veiculos' }, situacao: 'enviado' });
  });
});

describe('os documentos do DP que o cliente recebe', () => {
  it('junta por categoria, na ordem que o cliente vê, e deixa de fora o que não é do DP', () => {
    const d = dpDaEmpresa({ codigo: 462, nome: 'EMPRESA TESTE' }, [
      { id: '1', nome: 'Guia FGTS 11-2026.pdf', pasta: 'DEPARTAMENTO PESSOAL/11/FGTS', tamanho: 1 },
      { id: '2', nome: 'Folha de pagamento 11-2026.pdf', pasta: 'DEPARTAMENTO PESSOAL/11/FOLHA', tamanho: 1 },
      { id: '3', nome: 'Balancete.pdf', pasta: 'CONTÁBIL/11', tamanho: 1 },
    ]);
    expect(d.grupos.map(g => g.categoria)).toEqual(['folha', 'fgts']);
    expect(d.total).toBe(2);
    expect(d.resumo).toBe('Folha de pagamento e FGTS');
    expect(dpDaEmpresa({ codigo: 1, nome: 'X' }, []).resumo).toBe('');
  });
});

describe('os dados de teste da tela', () => {
  it('o dia movimentado enche os dois setores, com pedido novo, visto, atrasado, cancelado e concluído', () => {
    const d = dadosDeTeste('movimentado', AGORA);
    const banco = (codigo: number, id: string) => d.empresas.find(x => x.codigo === codigo)?.relacao.empresa.bancos.find(b => b.id === id)?.nome ?? '';
    const dp = filaDoSetor({ setor: 'dp', chamados: d.chamados, recebidos: d.recebidos, agora: AGORA, banco });
    expect(dp.pedidos.map(p => p.oQue + ' ' + p.titulo)).toEqual([
      'Demissão Paulo Sérgio Lima', 'Férias Renato Campos', 'Férias Sônia Batista', 'Admissão Bianca Rezende', 'Recálculo de guia FGTS ' + mesAnterior(AGORA).slice(5) + '/2026', 'Admissão Larissa Prado',
    ]);
    expect(dp.pedidos.find(p => p.titulo === 'Paulo Sérgio Lima')).toMatchObject({ tom: 'atrasado', noCliente: 'Enviada' });
    expect(dp.pedidos.find(p => p.titulo === 'Renato Campos')).toMatchObject({ noCliente: 'Vista pelo DP' });
    expect(dp.pedidos.find(p => p.titulo === 'Sônia Batista')).toMatchObject({ cancelado: true });
    expect(dp.comOCliente.map(p => p.titulo)).toEqual(['Diego Faria']);
    expect(dp.concluidos.map(p => p.titulo)).toEqual(['Marta Oliveira']);
    expect(dp.arquivos).toHaveLength(1);
    expect(dp.meses).toEqual([]);

    const fiscal = filaDoSetor({ setor: 'fiscal', chamados: d.chamados, recebidos: d.recebidos, agora: AGORA, banco });
    expect(fiscal.pedidos.map(p => p.oQue)).toEqual(['Recálculo de guia', 'Recálculo de guia', 'Pedido']);
    expect(fiscal.meses.map(m => m.codigo + ' ' + m.paraConferir + (m.avisoId ? ' aviso' : ''))).toEqual(['9103 3', '9101 5 aviso']);
    expect(fiscal.meses[1].documentos).toContain('Extrato Sicoob');
    expect(fiscal.arquivos.map(a => a.codigo)).toEqual([9105, 9101]);
    expect(fiscal.comOCliente).toHaveLength(1);
    expect(fiscal.comOCliente[0].tom).toBe('atrasado');

    const mes = mesAnterior(AGORA);
    const meses = d.empresas.map(e => mesDaEmpresa(e, e.relacao, d.recebidos, mes));
    expect(meses.find(m => m.codigo === 9102)).toMatchObject({ completa: true });
    expect(meses.find(m => m.codigo === 9101)).toMatchObject({ paraConferir: 5, faltam: 2 });
    expect(meses.find(m => m.codigo === 9104)).toMatchObject({ paraConferir: 0, conferidos: 0 });
    expect(dpDaEmpresa(d.empresas[2], d.dp[mes][9103] ?? []).total).toBe(0);
    expect(dpDaEmpresa(d.empresas[0], d.dp[mes][9101]).grupos.map(g => g.categoria)).toEqual(['folha', 'recibo', 'fgts', 'inss']);
  });

  it('o "nada a fazer" deixa as duas filas vazias e os meses sem nada para conferir', () => {
    const d = dadosDeTeste('em-dia', AGORA);
    for (const setor of ['dp', 'fiscal'] as const) {
      const f = filaDoSetor({ setor, chamados: d.chamados, recebidos: d.recebidos, agora: AGORA });
      expect(aFazer(f), setor).toBe(0);
      expect(f.comOCliente, setor).toEqual([]);
    }
    const mes = mesAnterior(AGORA);
    expect(d.empresas.filter(e => e.relacao.ligada).every(e => mesDaEmpresa(e, e.relacao, d.recebidos, mes).completa)).toBe(true);
  });

  it('só empresas inventadas: nenhum código de empresa de verdade', () => {
    const d = dadosDeTeste('movimentado', AGORA);
    expect(d.empresas.every(e => e.codigo >= 9100 && e.codigo < 9200)).toBe(true);
    expect([...d.chamados.flatMap(c => c.codigos), ...d.recebidos.map(r => r.codigo)].every(c => c >= 9100 && c < 9200)).toBe(true);
  });
});

describe('os três setores e o planilhão', () => {
  const d = dadosDeTeste('movimentado', AGORA);
  const mes = mesAnterior(AGORA);
  const p = planilhao(d.empresas.map(e => mesDaEmpresa(e, e.relacao, d.recebidos, mes)));
  const casa = (codigo: number, coluna: string) => p.linhas.find(l => l.codigo === codigo)!.casas.find(c => c.coluna === coluna)!;

  it('cada documento na coluna do setor dele', () => {
    expect(p.colunas.map(c => c.setor + ' ' + c.rotulo)).toEqual(['fiscal Entradas', 'fiscal Saídas', 'fiscal NFS-e', 'contabil Extratos', 'contabil Comprovantes', 'contabil Lucros', 'contabil Outros']);
    expect(['entradas', 'cte', 'faturamento'].map(setorDoDocumento)).toEqual(['fiscal', 'fiscal', 'fiscal']);
    expect(['extrato-itau', 'comprovantes', 'distribuicao', 'energia', 'veiculos', 'proprio-Contrato de frete'].map(setorDoDocumento)).toEqual(Array(6).fill('contabil'));
  });
  it('a casa diz o que pede ação; o check só com tudo conferido', () => {
    expect(casa(9101, 'entradas').situacao).toBe('conferir');
    expect(casa(9101, 'extrato')).toMatchObject({ situacao: 'conferir', dica: 'Extrato Sicoob: para conferir · Extrato Itaú: falta' });
    expect(casa(9102, 'extrato').situacao).toBe('conferido');
    expect(casa(9103, 'extrato').situacao).toBe('recusado');
    expect(casa(9101, 'nfse').situacao).toBe('nada');
    // o checklist desligado não cobra o que falta
    expect(casa(9105, 'entradas').situacao).toBe('nada');
  });
  it('dois bancos com um conferido mostram 1/2, sem o check', () => {
    const doisBancos = ['falta', 'conferido'].map(situacao => ({ item: { id: 'extrato-x', rotulo: 'Extrato' }, situacao: situacao as 'falta', arquivos: [], peloArquivo: false }));
    expect(casaDoPlanilhao('extrato', doisBancos, true)).toMatchObject({ situacao: 'falta', parte: '1/2' });
  });
  it('o filtro olha só as colunas do setor de quem vê', () => {
    const so = (setor: 'fiscal' | 'contabil', f: 'conferir' | 'faltando' | 'completas') => p.linhas.filter(l => linhaNoFiltro(l, p.colunas, setor, f)).map(l => l.codigo);
    expect(so('fiscal', 'conferir')).toEqual([9101, 9103]);
    expect(so('contabil', 'completas')).toEqual([9102]);
    expect(so('fiscal', 'faltando')).toEqual([9104]);
  });
  it('a fila de cada setor só com o que é dele, e nada se perde', () => {
    const f = (setor: 'fiscal' | 'contabil', tres = true) => filaDoSetor({ setor, tres, chamados: d.chamados, recebidos: d.recebidos, agora: AGORA });
    const conta = (setor: 'fiscal' | 'contabil', tres?: boolean) => f(setor, tres).meses.reduce((n, m) => n + m.paraConferir, 0);
    expect(conta('fiscal') + conta('contabil')).toBe(conta('fiscal', false));
    expect(f('fiscal').arquivos.length + f('contabil').arquivos.length).toBe(f('fiscal', false).arquivos.length);
    expect(f('fiscal').meses.flatMap(m => m.documentos).filter(n => /Extrato|Comprovante|lucro/i.test(n))).toEqual([]);
    expect(f('contabil').meses.flatMap(m => m.documentos).filter(n => /^Notas/i.test(n))).toEqual([]);
  });
});
