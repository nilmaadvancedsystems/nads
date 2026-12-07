import { describe, expect, it } from 'vitest';
import { lerPedidoDoPc, lerSinaisDosPcs, roboNoPc, textoDoPedidoDoPc } from './roboNoPc';

const AGORA = Date.parse('2026-12-07T16:45:00.000Z');
const ha = (min: number) => new Date(AGORA - min * 60000).toISOString();
const pc = { maquina: 'pc-vitor', uid: 'u1', rotulo: 'Vitor' };
const ped = (id: string, d: Record<string, unknown>) => lerPedidoDoPc(id, { codigo: 237, competencia: '2026-01', ate: '2026-10', criadoPorUid: 'u1', criadoEm: ha(5), ...d });
const sinais = (em: string) => lerSinaisDosPcs({ maquinas: { 'pc-vitor': { em, contabil: 'fechado', fiscal: 'ok' } } });

describe('o robô do PC de uma pessoa na Central', () => {
  it('o texto do pedido', () => {
    expect(textoDoPedidoDoPc(ped('a', { tipo: 'razaoConta', conta: '40101' }))).toBe('237: razão da 40101 (01/2026 a 10/2026)');
    expect(textoDoPedidoDoPc(ped('a', { tipo: 'razaoConta', conta: '40101', ate: '2026-01', lancamento: { acao: 'excluirVarios' } }))).toBe('237: excluir lançamentos da 40101 (01/2026)');
    expect(textoDoPedidoDoPc(ped('a', { tipo: 'fiscal', relatorio: 'entradas' }))).toBe('237: Entradas do Fiscal (01/2026 a 10/2026)');
  });
  it('só os pedidos da conta do dono e desta máquina; o relógio adiantado do PC não vira futuro', () => {
    const pedidos = [
      ped('1', { status: 'trabalhando', tipo: 'fiscal', relatorio: 'saidas', onde: 'pc-vitor', inicioEm: ha(1), andamento: { etapa: 'exportando', pct: 88 } }),
      ped('2', { status: 'pendentePc', tipo: 'balancetePeriodo' }),
      ped('3', { status: 'pendentePc', tipo: 'fiscal', criadoPorUid: 'u2' }),
      ped('4', { status: 'pronto', tipo: 'mensal', onde: 'servidor', fimEm: ha(2) }),
      ped('5', { status: 'erro', tipo: 'razaoConta', conta: '10502', onde: 'pc-vitor', fimEm: ha(3), erro: 'Movimento não importado' }),
    ];
    const { maquina, robo } = roboNoPc(pc, { sinais: sinais(ha(-1.5)), pedidos }, AGORA);
    expect([maquina.tom, maquina.rotulo, maquina.sinal]).toEqual(['ok', 'Ligada', 'agora há pouco']);
    expect(robo.rotulo).toBe('Trabalhando');
    expect(robo.agora).toEqual(['237: Saídas do Fiscal (01/2026 a 10/2026), exportando (88%)']);
    expect(robo.noPc!.naFila.map(x => x.id)).toEqual(['2']);
    expect(robo.noPc!.atividades.map(x => x.id)).toEqual(['5']);
    expect(robo.noPc!.programas).toEqual([{ nome: 'Contábil', estado: 'fechado' }, { nome: 'Fiscal', estado: 'aberto' }]);
    expect(robo.errosHoje).toBe(1);
  });
  it('PC desligado não pede atenção; com pedido esperando, pede', () => {
    expect(roboNoPc(pc, { sinais: sinais(ha(300)), pedidos: [] }, AGORA).robo).toMatchObject({ tom: 'neutro', rotulo: 'Desligado', motivo: '' });
    expect(roboNoPc(pc, { sinais: sinais(ha(300)), pedidos: [ped('2', { status: 'pendentePc' })] }, AGORA).robo.tom).toBe('aviso');
    expect(roboNoPc(pc, { sinais: {}, pedidos: [] }, AGORA).maquina.rotulo).toBe('Sem informação');
  });
});
