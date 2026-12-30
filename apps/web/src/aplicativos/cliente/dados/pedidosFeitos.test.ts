import { areaCliente as ac } from '@nads/core';
import { expect, it } from 'vitest';
import { arquivoRecusado, pedidosFeitos, TEXTO_DO_CANCELAMENTO } from './pedidosFeitos';
import { textoDoRecalculo } from './recalculo';
import { textoDasFerias } from './regras';

const texto = textoDasFerias({ empregado: 'Ana Exemplo', inicio: '01/02/2027', dias: '30 dias', adiantar13: false, observacoes: '' });
const c = (id: string, mais: Partial<ac.ChamadoDoCliente> = {}): ac.ChamadoDoCliente => ({ id, tipo: 'ferias', titulo: 'Férias', situacao: 'aberto', mensagens: [{ de: 'cliente', autor: 'Você', texto, em: '2026-12-2' + id + 'T10:00:00Z' }], ...mais });

it('diz de quem é, o que foi pedido e se o DP viu ou atendeu', () => {
  const r = pedidosFeitos([
    c('1', { situacao: 'concluido' }), c('2'), c('3', { passo: { nome: 'Pedido recebido', n: 1, total: 3 } }),
    c('4', { situacao: 'em andamento', passo: { nome: 'Férias calculadas', n: 2, total: 3 } }), c('5', { situacao: 'respondido' }), c('6', { tipo: 'documento' }),
  ]);
  expect(r.map(x => [x.id, x.etapa, x.nota])).toEqual([
    ['5', 1, 'O DP respondeu'], ['4', 1, 'Férias calculadas'], ['3', 1, 'O DP está cuidando'], ['2', 0, 'O DP ainda não viu'], ['1', 2, ''],
  ]);
  expect(r[0]).toMatchObject({ quem: 'Ana Exemplo', oQue: 'Férias · a partir de 01/02/2027' });
});
it('sem o texto do formulário, vale o título', () => {
  expect(pedidosFeitos([c('1', { titulo: 'Férias do João', mensagens: [{ de: 'cliente', autor: 'Você', texto: 'O João pode sair?', em: '2026-12-01T10:00:00Z' }] })])[0]).toMatchObject({ quem: 'Férias do João', oQue: 'Férias', dados: [] });
});

const guia = (nome: string, data: string) => ({ nome, ref: '11/2026', valor: 'R$ 1.234,56', data });
const recalculo = (id: string, guias: ReturnType<typeof guia>[], mais: Partial<ac.ChamadoDoCliente> = {}) =>
  c(id, { tipo: 'documento', titulo: 'Recalcular guia', mensagens: [{ de: 'cliente', autor: 'Você', texto: textoDoRecalculo(guias), em: '2026-12-29T10:00:00Z' }], ...mais });
it('o recálculo de guias entra no histórico (30/12/2026); os outros pedidos de documento, não', () => {
  const [um] = pedidosFeitos([recalculo('1', [guia('Simples Nacional', '30/12/2026')])]);
  expect(um).toMatchObject({ assunto: 'recalculo', quem: 'Simples Nacional', oQue: 'Recálculo · para pagar em 30/12/2026', etapa: 0, podeCancelar: true, dados: [{ rotulo: 'Simples Nacional · 11/2026', valor: 'R$ 1.234,56, para 30/12/2026' }] });
  expect(pedidosFeitos([recalculo('1', [guia('FGTS', '30/12/2026'), guia('INSS', '04/01/2027')])])[0]).toMatchObject({ quem: 'FGTS e mais 1', oQue: 'Recálculo · um dia para cada guia' });
  expect(pedidosFeitos([c('1', { tipo: 'documento' })])).toEqual([]);
});
it('o envio de documentos entra no histórico, sem cancelar (30/12/2026)', () => {
  const texto = ac.textoDoEnvio('2026-11', [{ documento: 'Notas de entrada', arquivos: 3 }, { documento: 'Extrato Sicoob', arquivos: 1 }]);
  const [e] = pedidosFeitos([c('1', { tipo: 'documento', titulo: 'Documentos de 11/2026 enviados', mensagens: [{ de: 'cliente', autor: 'Você', texto, em: '2026-12-30T10:00:00Z' }] })]);
  expect(e).toMatchObject({ assunto: 'envio', quem: 'Documentos de 11/2026', oQue: 'Envio · 4 arquivos', etapa: 0, podeCancelar: false, dados: [{ rotulo: 'Notas de entrada', valor: '3 arquivos' }, { rotulo: 'Extrato Sicoob', valor: '1 arquivo' }] });
});
it('a cancelada vai para baixo e não cancela de novo; a atendida também não', () => {
  const base = c('1');
  const cancelada = { ...base, mensagens: [...base.mensagens, { de: 'cliente' as const, autor: 'Você', texto: TEXTO_DO_CANCELAMENTO, em: '2026-12-30T10:00:00Z' }] };
  const r = pedidosFeitos([cancelada, c('2'), c('3', { situacao: 'concluido' })]);
  expect(r.map(x => [x.id, x.cancelada, x.podeCancelar])).toEqual([['2', false, true], ['3', false, false], ['1', true, false]]);
});
it('o documento recusado aparece com o motivo e volta a ser pedido, até chegar outro (30/12/2026)', () => {
  const e = (id: string, nome: string, recebidoEm: string, mais: Partial<ac.ReciboDeEnvio> = {}): ac.ReciboDeEnvio => ({ id, nome, tipo: 'outro', tamanho: 1, recebidoEm, ...mais });
  const lucro = e('1', 'Relação 11-2026 distribuicao - 24-11-2026 - R$ 1.000,00 - Sicoob.pdf', '2026-12-30T13:00:00Z', { recusa: { motivo: 'Valor errado', em: '2026-12-30T14:00:00Z' } });
  const [r] = pedidosFeitos([c('9', { situacao: 'concluido' })], [lucro, e('2', 'outro.pdf', '2026-12-30T13:00:00Z')]);
  expect(r).toMatchObject({ id: 'rec-1', assunto: 'recusado', quem: 'Distribuição de lucro, 24/11/2026 - R$ 1.000,00 - Sicoob', oQue: 'Documento de 11/2026', podeCancelar: false, respostas: [{ texto: 'Valor errado' }], recusado: { competencia: '2026-11', item: 'distribuicao', reenviado: false } });
  const novo = e('3', 'Relação 11-2026 distribuicao - 24-11-2026 - R$ 900,00 - Sicoob.pdf', '2026-12-30T15:00:00Z');
  expect(arquivoRecusado(lucro, [lucro, novo])?.recusado?.reenviado).toBe(true);
  // de outro mês não resolve
  expect(arquivoRecusado(lucro, [lucro, e('4', 'Relação 12-2026 distribuicao - não teve.pdf', '2026-12-30T15:00:00Z')])?.recusado?.reenviado).toBe(false);
  expect(arquivoRecusado(novo, [novo])).toBeNull();
});
it('o arquivo solto recusado não se resolve com qualquer outro, só com um do mesmo nome, e sai em 30 dias', () => {
  const HOJE = new Date('2026-12-30T18:00:00Z');
  const e = (id: string, nome: string, recebidoEm: string, mais: Partial<ac.ReciboDeEnvio> = {}): ac.ReciboDeEnvio => ({ id, nome, tipo: 'outro', tamanho: 1, recebidoEm, ...mais });
  const contrato = e('1', 'contrato.pdf', '2026-12-28T13:00:00Z', { recusa: { motivo: 'Ilegível', em: '2026-12-28T14:00:00Z' } });
  const com = (nome: string) => arquivoRecusado(contrato, [contrato, e('2', nome, '2026-12-29T10:00:00Z')], HOJE)?.recusado?.reenviado;
  expect(['alvara.pdf', 'Relação 12-2026 entradas - nota.pdf', 'Contrato.PDF'].map(com)).toEqual([false, false, true]);
  const depois = new Date('2027-02-10T12:00:00Z');
  expect(pedidosFeitos([], [contrato], HOJE)).toHaveLength(1);
  expect(pedidosFeitos([], [contrato], depois)).toEqual([]);
  // o da relação do mês continua pedindo: o documento ainda falta
  const daRelacao = e('3', 'Relação 11-2026 entradas - a.xml', '2026-12-28T13:00:00Z', { recusa: { motivo: 'Outro mês', em: '2026-12-28T14:00:00Z' } });
  expect(pedidosFeitos([], [daRelacao], depois)).toHaveLength(1);
});
it('o "Enviar de novo" do arquivo solto resolve a recusa, com o nome que o celular der', () => {
  const e = (id: string, nome: string, recebidoEm: string, mais: Partial<ac.ReciboDeEnvio> = {}): ac.ReciboDeEnvio => ({ id, nome, tipo: 'comprovante', tamanho: 1, recebidoEm, ...mais });
  const foto = e('1', 'foto1.jpg', '2026-12-28T11:00:00Z', { recusa: { motivo: 'Ilegível', em: '2026-12-28T12:00:00Z' } });
  const HOJE = new Date('2026-12-30T18:00:00Z');
  const prefixo = arquivoRecusado(foto, [foto], HOJE)!.recusado!.prefixo;
  const nova = e('2', ac.nomeComPrefixo(prefixo, 'foto2.jpg'), '2026-12-28T13:00:00Z');
  expect(nova.nome).toBe('foto1 - foto2.jpg');
  expect(arquivoRecusado(foto, [foto, nova], HOJE)?.recusado?.reenviado).toBe(true);
  // a segunda também recusada: a terceira resolve as duas
  const ruim = { ...nova, recusa: { motivo: 'Cortada', em: '2026-12-28T14:00:00Z' } };
  const terceira = e('3', ac.nomeComPrefixo(arquivoRecusado(ruim, [foto, ruim], HOJE)!.recusado!.prefixo, 'foto3.jpg'), '2026-12-28T15:00:00Z');
  expect([foto, ruim].map(x => arquivoRecusado(x, [foto, ruim, terceira], HOJE)?.recusado?.reenviado)).toEqual([true, true]);
});
it('recusado por ser do mês errado: o reenvio resolve só o dele, e o prefixo antigo ainda vale (30/12/2026)', () => {
  const HOJE = new Date('2026-12-30T18:00:00Z');
  const e = (id: string, nome: string, recebidoEm: string, mais: Partial<ac.ReciboDeEnvio> = {}): ac.ReciboDeEnvio => ({ id, nome, tipo: 'extrato', tamanho: 1, recebidoEm, ...mais });
  const recusa = { motivo: 'Outro mês', em: '2026-12-28T12:00:00Z' };
  const outubro = e('1', 'Extrato 10-2026.pdf', '2026-12-28T11:00:00Z', { recusa }), setembro = e('2', 'Extrato 09-2026.pdf', '2026-12-28T11:00:00Z', { recusa });
  const nome = ac.nomeComPrefixo(arquivoRecusado(outubro, [outubro], HOJE)!.recusado!.prefixo, 'Extrato 11-2026.pdf');
  expect(ac.competenciaDoEnvio('extrato', HOJE, nome)).toBe('2026-11');
  const resolvidos = (novo: string) => [outubro, setembro].map(x => arquivoRecusado(x, [outubro, setembro, e('3', novo, '2026-12-29T10:00:00Z')], HOJE)?.recusado?.reenviado);
  expect(resolvidos(nome)).toEqual([true, false]);
  expect(resolvidos('Extrato 10-2026 - Extrato 11-2026.pdf')).toEqual([true, false]);
  // o nome próprio que só parece o da Relação do mês é arquivo solto: perde o mês e se resolve
  const parecido = e('4', 'Relação 10-2026 pagamentos.pdf', '2026-12-28T11:00:00Z', { recusa });
  const outro = ac.nomeComPrefixo(arquivoRecusado(parecido, [parecido], HOJE)!.recusado!.prefixo, 'Pagamentos 11-2026.pdf');
  expect(ac.competenciaDoEnvio('extrato', HOJE, outro)).toBe('2026-11');
  expect(arquivoRecusado(parecido, [parecido, e('5', outro, '2026-12-29T10:00:00Z')], HOJE)?.recusado?.reenviado).toBe(true);
});
