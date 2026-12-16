import { describe, expect, it } from 'vitest';
import { execucaoNova, reinfPeloFiscal } from '../regras/execucao';
import { cobrancasDaReinf, cobrarReinf, lembreteDaReinf, marcarCobrancasVistas, porqueNaoCobrarReinf, prazoDaReinf, reinfCobradasDe, reinfCobradasTransmitidas, ultimaCobrancaDaReinf } from './cobrancaDaReinf';

const nova = () => execucaoNova('EMPRESA EXEMPLO LTDA', 900, '2026-11', 'dp');
const quem = { porUid: 'u-dp', por: 'Savio', paraUid: 'u-fiscal', para: 'Gustavo.S' };
const manha = new Date(2026, 11, 14, 9, 0);
const tarde = new Date(2026, 11, 14, 16, 0);
const amanha = new Date(2026, 11, 15, 9, 0);

describe('a cobrança da REINF', () => {
  it('cobra e guarda quem cobrou e quem foi cobrado, pelo login', () => {
    const r = cobrarReinf(nova(), quem, manha)!;
    expect(ultimaCobrancaDaReinf(r.execucao)).toMatchObject({ porUid: 'u-dp', paraUid: 'u-fiscal' });
    expect(r.evento.tipo).toBe('cobranca');
  });

  it('não repete no mesmo dia; no dia seguinte, sim', () => {
    const ex = cobrarReinf(nova(), quem, manha)!.execucao;
    expect(cobrarReinf(ex, quem, tarde)).toBeNull();
    expect(porqueNaoCobrarReinf(ex, 'u-fiscal', tarde)).toMatch(/hoje/);
    expect(cobrarReinf(ex, quem, amanha)).not.toBeNull();
  });

  it('sem login do responsável fiscal ou já transmitida, não cobra', () => {
    expect(cobrarReinf(nova(), { ...quem, paraUid: '' }, manha)).toBeNull();
    const feita = reinfPeloFiscal(nova(), 'Gustavo.S', '', manha).execucao;
    expect(cobrarReinf(feita, quem, manha)).toBeNull();
  });

  it('a pendência some quando o Fiscal transmite, e quem cobrou fica sabendo', () => {
    const cobrada = cobrarReinf(nova(), quem, manha)!.execucao;
    expect(reinfCobradasDe([cobrada], 'u-fiscal')).toHaveLength(1);
    expect(reinfCobradasTransmitidas([cobrada], 'u-dp')).toHaveLength(0);
    const feita = reinfPeloFiscal(cobrada, 'Gustavo.S', '', tarde).execucao;
    expect(reinfCobradasDe([feita], 'u-fiscal')).toHaveLength(0);
    expect(reinfCobradasTransmitidas([feita], 'u-dp')).toMatchObject([{ por: 'Gustavo.S' }]);
  });

  it('o histórico guarda quando o fiscal viu a cobrança; só o cobrado marca, e só uma vez', () => {
    const um = cobrarReinf(nova(), quem, manha)!.execucao;
    const dois = cobrarReinf(um, quem, amanha)!.execucao;
    const ids = cobrancasDaReinf(dois).map(c => c.id);
    expect(cobrancasDaReinf(dois).every(c => !c.vistaEm)).toBe(true);
    expect(marcarCobrancasVistas(dois, ids, { uid: 'u-outro', nome: 'Outro' }, tarde)).toBeNull();
    const vista = marcarCobrancasVistas(dois, ids, { uid: 'u-fiscal', nome: 'Gustavo.S' }, tarde)!;
    expect(cobrancasDaReinf(vista.execucao).map(c => c.vistaEm)).toEqual([tarde.toISOString(), tarde.toISOString()]);
    expect(vista.evento.observacao).toMatch(/vista por Gustavo.S/);
    expect(marcarCobrancasVistas(vista.execucao, ids, { uid: 'u-fiscal', nome: 'Gustavo.S' }, amanha)).toBeNull();
  });

  it('o prazo é o dia 15 do mês seguinte (antecipa se não for dia útil)', () => {
    expect(prazoDaReinf('2026-11')).toBe('2026-12-15');
    // 15/11/2026 é domingo (e feriado): antecipa para sexta, 13/11
    expect(prazoDaReinf('2026-10')).toBe('2026-11-13');
  });
});

describe('o lembrete automático da REINF, sempre com o dia atualizado', () => {
  const empresas = [{ codigo: 40, nome: 'MADEIREIRA MIRANDA' }, { codigo: 49, nome: 'POSTO ALTA FLORESTA' }, { codigo: 66, nome: 'COMERCIO 66' }];
  const exDe = (nome: string, codigo: number) => execucaoNova(nome, codigo, '2026-11', 'dp');
  const transmitida = (nome: string, codigo: number, quando: Date) => reinfPeloFiscal(exDe(nome, codigo), 'Heverton', '', quando).execucao;
  const dia = (d: number, h = 9) => new Date(2026, 11, d, h, 0);

  it('fora do dia 13 ao 15 não há lembrete', () => {
    expect(lembreteDaReinf('2026-11', empresas, [], dia(12))).toBeNull();
    expect(lembreteDaReinf('2026-11', empresas, [], dia(16))).toBeNull();
  });

  it('a contagem regressiva: faltam 2 dias, falta 1 dia, vence hoje', () => {
    expect(lembreteDaReinf('2026-11', empresas, [], dia(13))?.contagem).toBe('Faltam 2 dias');
    expect(lembreteDaReinf('2026-11', empresas, [], dia(14))?.contagem).toBe('Falta 1 dia');
    expect(lembreteDaReinf('2026-11', empresas, [], dia(15))?.contagem).toBe('Vence hoje');
  });

  it('o de hoje sai sem as que a pessoa marcou ontem, com o dia de hoje', () => {
    const d13 = lembreteDaReinf('2026-11', empresas, [], dia(13))!;
    expect(d13.faltam.map(e => e.codigo)).toEqual([40, 49, 66]);
    // no dia 13 à tarde, marcou a 40
    const exs = [transmitida('MADEIREIRA MIRANDA', 40, dia(13, 17))];
    const d14 = lembreteDaReinf('2026-11', empresas, exs, dia(14))!;
    expect(d14.dia).toBe('2026-12-14');
    expect(d14.faltam.map(e => e.codigo)).toEqual([49, 66]);
  });

  it('marcar durante o dia já tira da lista; sem nenhuma, o lembrete some', () => {
    const exs = [transmitida('MADEIREIRA MIRANDA', 40, dia(14, 8)), transmitida('POSTO ALTA FLORESTA', 49, dia(14, 10))];
    expect(lembreteDaReinf('2026-11', empresas, exs, dia(14, 11))!.faltam.map(e => e.codigo)).toEqual([66]);
    const todas = [...exs, transmitida('COMERCIO 66', 66, dia(14, 12))];
    expect(lembreteDaReinf('2026-11', empresas, todas, dia(14, 13))).toBeNull();
  });
});
