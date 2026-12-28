// CNPJ com letras (desde 31/07/2026) no LCDPR. Dados inventados.
import { describe, expect, it } from 'vitest';
import { chavesDoTexto, cnpjDoTexto, cnpjValido, cpfCnpjFormatado, documentosDoTexto, fornecedoresDasLinhas, lerPagina, partesDaChave } from '.';

const CNPJ = '12ABC34501DE35';
const CHAVE = '31261212ABC34501DE35550010000001231123456782';

describe('CNPJ com letras', () => {
  it('valida e formata; o de número continua igual', () => {
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true);
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cpfCnpjFormatado(CNPJ)).toBe('12.ABC.345/01DE-35');
    expect(cpfCnpjFormatado('11222333000181')).toBe('11.222.333/0001-81');
  });
  it('acha no texto, na ordem em que aparece', () => {
    expect(cnpjDoTexto('FICTICIA LTDA 12.ABC.345/01DE-35 e 11.222.333/0001-81')).toBe(CNPJ);
    expect(cnpjDoTexto('FICTICIA 11.222.333/0001-81 e 12.ABC.345/01DE-35')).toBe('11222333000181');
    expect(documentosDoTexto('A 12.ABC.345/01DE-35 B 11.222.333/0001-81')).toEqual([CNPJ, '11222333000181']);
  });
  it('lê a chave com letras, inteira, em grupos e pelo código de barras', () => {
    expect(chavesDoTexto(CHAVE.replace(/(.{4})/g, '$1 ').trim())).toEqual([CHAVE]);
    expect(partesDaChave(CHAVE).cnpj).toBe(CNPJ);
    const p = lerPagina('DANFE', { arquivo: 'a.pdf', pagina: 1, codigos: [CHAVE] });
    expect(p).toMatchObject({ chave: CHAVE, documentos: [CNPJ], numero: '123' });
  });
  it('aprende a conta do fornecedor', () => {
    const linha = { cnpj: '12.ABC.345/01DE-35', conta: '924' };
    expect(fornecedoresDasLinhas([linha, linha])[0]).toMatchObject({ cnpj: CNPJ, conta: '924' });
  });
});
