import { describe, expect, it } from 'vitest';
import { semCnpjNoNome } from './nomeDoCliente';

describe('o nome do MEI sem o começo do CNPJ', () => {
  it('tira o de números, como antes, e o com letras', () => {
    expect(semCnpjNoNome('70.162.470 FELIPE INVENTADO')).toBe('FELIPE INVENTADO');
    expect(semCnpjNoNome('12.ABC.345 FELIPE INVENTADO')).toBe('FELIPE INVENTADO');
  });
  it('o nome comum fica como está', () => {
    expect(semCnpjNoNome('PADARIA INVENTADA LTDA')).toBe('PADARIA INVENTADA LTDA');
    expect(semCnpjNoNome('A.B.C COMERCIO')).toBe('A.B.C COMERCIO');
    expect(semCnpjNoNome('3 IRMAOS LTDA')).toBe('3 IRMAOS LTDA');
    expect(semCnpjNoNome('70.162.470 ')).toBe('70.162.470 ');
  });
});
