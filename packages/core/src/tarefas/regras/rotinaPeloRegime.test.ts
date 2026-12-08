import { afterEach, describe, expect, it } from 'vitest';
import { ROTINA_CONTABIL } from '../rotinas/contabil';
import { ROTINA_FISCAL } from '../rotinas/fiscal';
import { usarAjustesDoCadastro, usarRegimesDoCadastro } from './execucao';
import { rotinaPeloRegime } from './visao';

const tem = (meses: string[]) => rotinaPeloRegime(ROTINA_CONTABIL, 9001, meses).etapas.some(e => e.id === 'simples');

describe('a etapa Simples Nacional a recolher pelo regime', () => {
  afterEach(() => { usarRegimesDoCadastro(() => ''); usarAjustesDoCadastro(() => undefined); });

  it('sai da Presumido e da Real; fica na do Simples e na sem regime', () => {
    for (const [regime, esperado] of [['Presumido', false], ['Real', false], ['Simples', true], ['', true]] as const) {
      usarRegimesDoCadastro(() => regime);
      expect(tem(['2026-01', '2026-10'])).toBe(esperado);
    }
  });

  it('só ela sai, e o Fiscal não muda', () => {
    usarRegimesDoCadastro(() => 'Presumido');
    expect(rotinaPeloRegime(ROTINA_CONTABIL, 9001, ['2026-10']).etapas.length).toBe(ROTINA_CONTABIL.etapas.length - 1);
    expect(rotinaPeloRegime(ROTINA_FISCAL, 9001, ['2026-10'])).toBe(ROTINA_FISCAL);
  });

  it('a que mudou de regime no meio do período continua com a etapa', () => {
    usarRegimesDoCadastro((_, c) => (c && c < '2026-07' ? 'Simples' : 'Presumido'));
    expect(tem(['2026-06', '2026-07'])).toBe(true);
    expect(tem(['2026-07', '2026-08'])).toBe(false);
  });

  it('o Cadastro › Obrigações liga a etapa na empresa', () => {
    usarRegimesDoCadastro(() => 'Presumido');
    usarAjustesDoCadastro(() => ({ contabil: { simples: { ligada: true } } }));
    expect(tem(['2026-10'])).toBe(true);
  });
});
