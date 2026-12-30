import { areaCliente as ac } from '@nads/core';
import { expect, it } from 'vitest';
import { pedidosFeitos, TEXTO_DO_CANCELAMENTO } from './pedidosFeitos';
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
