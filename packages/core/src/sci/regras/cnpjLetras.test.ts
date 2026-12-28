// CNPJ com letras (desde 31/07/2026) no SCI. Dados inventados.
import { describe, expect, it } from 'vitest';
import { chaveDoXml, chavesDasUrls, conferirComOSci, tipoNoIntegra } from '../integracao/integraNet';
import type { LancamentoSci } from '../tipos';
import type { LancamentoDaConsulta } from './consulta';
import { diferencasNoSci } from './importacao';
import { documentoComMascara, nomeDaPlanilhaSci, participanteValido } from './planilha';

const CHAVE = '31261212ABC34501DE35550010000001231123456782';

describe('CNPJ com letras', () => {
  it('máscara, participante e nome da planilha; o de número continua igual', () => {
    expect(documentoComMascara('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
    expect(documentoComMascara('11222333000181')).toBe('11.222.333/0001-81');
    expect(participanteValido('12.ABC.345/01DE-35')).toBe('12ABC34501DE35');
    expect(participanteValido('12.ABC.345/01DE-35', '12ABC34501DE35')).toBe('');
    expect(nomeDaPlanilhaSci('12.ABC.345/01DE-35', '2026-12')).toBe('sci_12ABC34501DE35_2026-12.xlsx');
  });
  it('o participante na conferência com o SCI, com ou sem a máscara', () => {
    const base = { data: '2026-12-01', debito: '1', credito: '2', valor: 100, historico: '', complemento: '', participanteC: '' };
    const l = { ...base, participanteD: '12ABC34501DE35' } as unknown as LancamentoSci;
    const noSci = (participanteD: string) => ({ ...base, participanteD }) as unknown as LancamentoDaConsulta;
    expect(diferencasNoSci(l, noSci('12.ABC.345/01DE-35'))).toEqual([]);
    expect(diferencasNoSci(l, noSci('11222333000181'))).toEqual(['participante a débito: no SCI 11222333000181']);
  });
  it('a chave com letras no Integra NET', () => {
    const xml = '<infNFe Id="NFe' + CHAVE + '">';
    expect(chaveDoXml(xml)).toBe(CHAVE);
    expect(tipoNoIntegra(xml)).toBe('nfe');
    expect(chavesDasUrls(['https://x/' + CHAVE + '.xml?a=1'])).toEqual([CHAVE]);
    expect(conferirComOSci([CHAVE], [CHAVE])).toMatchObject({ noSieg: 1, noSci: 1, faltamNoSci: [] });
  });
});
