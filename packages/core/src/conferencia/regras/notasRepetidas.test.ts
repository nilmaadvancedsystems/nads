// A mesma nota de serviço duas vezes no Fiscal, com o número curto e o da NFS-e nacional (a 66, 09/12/2026).
import { describe, expect, it } from 'vitest';
import type { NotaServico } from '../tipos';
import { mesclarServicos, mesmaNotaComOutroNumero, semNotasRepetidas } from './importacao';

const nota = (numero: string, extra: Partial<NotaServico> = {}): NotaServico => ({
  data: '23/02/2026', comp: '2026-02', numero, lanc: '', codPart: '', cnpj: '27872981/0001-13', nome: 'NILMA DIAS OLIVEIRA - ME', valor: 1650, ...extra,
});

describe('a mesma nota com outro número', () => {
  it('3192 e 2600000003192 do mesmo fornecedor, dia e valor são a mesma nota', () => {
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('2600000003192'))).toBe(true);
    expect(mesmaNotaComOutroNumero(nota('2600000003192'), nota('3192'))).toBe(true);
  });

  it('outro dia, outro valor, outro fornecedor ou outro número não são', () => {
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('2600000003192', { data: '24/02/2026' }))).toBe(false);
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('2600000003192', { valor: 1505 }))).toBe(false);
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('2600000003192', { cnpj: '35473014000107' }))).toBe(false);
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('2600000013192'))).toBe(false);
    expect(mesmaNotaComOutroNumero(nota('192'), nota('3192'))).toBe(false);
    expect(mesmaNotaComOutroNumero(nota('3192'), nota('3192'))).toBe(false);
  });

  it('sem CNPJ, vale o nome', () => {
    expect(mesmaNotaComOutroNumero(nota('3192', { cnpj: '' }), nota('2600000003192', { cnpj: '' }))).toBe(true);
    expect(mesmaNotaComOutroNumero(nota('3192', { cnpj: '' }), nota('2600000003192', { cnpj: '', nome: 'OUTRA' }))).toBe(false);
  });

  it('fica uma só, a do número completo', () => {
    const r = semNotasRepetidas([nota('2600000003192'), nota('3192'), nota('3256', { data: '05/03/2026' })]);
    expect(r.repetidas).toBe(1);
    expect(r.notas.map(n => n.numero)).toEqual(['2600000003192', '3256']);
  });

  it('sobrepor com as duas no arquivo guarda uma', () => {
    const m = mesclarServicos([], [nota('2600000003192'), nota('3192')], 'sobrepor');
    expect(m.notas.map(n => n.numero)).toEqual(['2600000003192']);
    expect(m.repetidas).toBe(1);
  });

  it('importar apenas novas tira a repetida que já estava guardada e não põe de volta', () => {
    const m = mesclarServicos([nota('2600000003192'), nota('3192')], [nota('2600000003192'), nota('3192')], 'novas');
    expect(m.notas.map(n => n.numero)).toEqual(['2600000003192']);
    expect(m.repetidas).toBe(1);
    expect(m.adicionadas).toBe(0);
  });

  it('a guardada com o número curto fica com o número completo quando ele chega', () => {
    const m = mesclarServicos([nota('3192')], [nota('2600000003192')], 'novas');
    expect(m.notas.map(n => n.numero)).toEqual(['2600000003192']);
    expect(m.adicionadas).toBe(0);
  });
});
