import { describe, expect, it } from 'vitest';
import type { Nota } from '../../conferencia/tipos';
import type { NotaDoSieg } from '../sieg';
import { conferirComAlterdata, conferirComSieg, lerSintegra, resumirSintegra } from './index';

// os dados são inventados
const t = (s: string, n: number) => s.slice(0, n).padEnd(n, ' ');
const z = (v: number | string, n: number) => String(v).padStart(n, '0');
const v = (reais: number, n = 13) => z(Math.round(reais * 100), n);

const EMPRESA = '27872981000113';
const OUTRA = '11222333000181';

const r10 = '10' + EMPRESA + t('0012345670012', 14) + t('TRANSPORTES EXEMPLO LTDA', 35) + t('CIDADE', 30) + 'MG' + z(0, 10) + '20260901' + '20260930' + '3' + '3' + '1';
const r50 = (cfop: string, valor: number) =>
  '50' + OUTRA + t('ISENTO', 14) + '20260905' + 'MG' + '55' + t('1', 3) + z(123, 6) + cfop + 'T' + v(valor) + v(valor) + v(0) + v(0) + v(0) + z(0, 4) + 'N';
const r70 = (cfop: string, numero: number, valor: number) =>
  '70' + OUTRA + t('ISENTO', 14) + '20260905' + 'MG' + '57' + '1' + t('', 2) + z(numero, 6) + cfop + v(valor) + v(valor, 14) + v(0, 14) + v(0, 14) + v(0, 14) + '1' + 'N';

describe('a nota com dois CFOP', () => {
  const a = lerSintegra([r10, r50('1102', 1000), r50('1403', 500)].join('\n'));
  it('no resumo, cada CFOP com o valor da própria linha 50', () => {
    const r = resumirSintegra(a);
    expect(r.entradas.porCfop.map(x => [x.cfop, x.notas, x.valor])).toEqual([['1102', 1, 1000], ['1403', 1, 500]]);
    expect([r.entradas.notas, r.entradas.valor]).toEqual([1, 1500]);
  });
  it('na conferência com o Alterdata, sem diferença que não existe', () => {
    const nota = (cfop: string, valor: number) => ({ numero: '123', cfop, valor, doc: OUTRA }) as unknown as Nota;
    const c = conferirComAlterdata(a, [nota('1102', 1000), nota('1403', 500)], []);
    expect(c.porCfop).toEqual([
      { cfop: '1102', notasSintegra: 1, notasAlterdata: 1, valorSintegra: 1000, valorAlterdata: 1000 },
      { cfop: '1403', notasSintegra: 1, notasAlterdata: 1, valorSintegra: 500, valorAlterdata: 500 },
    ]);
  });
});

describe('o CT-e emitido pela própria empresa (registro 70 de saída)', () => {
  it('é emissão própria e casa com o SIEG', () => {
    const a = lerSintegra([r10, r70('5353', 50, 300)].join('\n'));
    expect(a.notas[0].emitente).toBe('P');
    const chave = '31' + '2609' + EMPRESA + '57' + '001' + z(50, 9) + '1' + z(12345678, 8) + '0';
    const s: NotaDoSieg = { tipo: 'CT-e', numero: '50', serie: '1', data: '05/09/2026', emitente: { doc: EMPRESA, nome: 'X' }, destinatario: { doc: OUTRA, nome: 'Y' }, valor: 300, chave };
    const c = conferirComSieg(a, { emitidas: [s], recebidas: [] });
    expect([c.casadas, c.soNoSieg.length, c.soNoSintegra.length]).toEqual([1, 0, 0]);
  });
  it('o de entrada continua de terceiros', () => {
    expect(lerSintegra([r10, r70('1353', 50, 300)].join('\n')).notas[0].emitente).toBe('T');
  });
});
