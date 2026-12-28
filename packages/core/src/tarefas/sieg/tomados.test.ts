import { describe, expect, it } from 'vitest';
import { ehTomado, mesmoDocumentoDoSieg } from './tomados';

describe('o que é tomado no SIEG', () => {
  it('o documento: o zero à esquerda perdido e o produtor rural com o número de 14 dígitos', () => {
    expect(mesmoDocumentoDoSieg('01222333000181', '1222333000181')).toBe(true);
    expect(mesmoDocumentoDoSieg('52998224725', '52998224700199')).toBe(true);
    expect(mesmoDocumentoDoSieg('11222333000181', '11222333000262')).toBe(false);
    expect(mesmoDocumentoDoSieg('', '')).toBe(false);
  });
  it('o CT-e OS traz o tomador fora do ide', () => {
    const x = '<CTeOS><infCte Id="CTe31261212345678000195670010000000011123456780"><ide><mod>67</mod></ide><emit><CNPJ>12345678000195</CNPJ></emit><toma><CNPJ>11222333000181</CNPJ></toma></infCte></CTeOS>';
    expect(ehTomado(x, '11222333000181')).toBe(true);
    expect(ehTomado(x, '12345678000195')).toBe(false);
  });
  it('a NFS-e em que o cliente é só o intermediário não é tomada', () => {
    const x = '<NFSe><DPS><prest><CNPJ>12345678000195</CNPJ></prest><toma><CNPJ>99888777000166</CNPJ></toma><interm><CNPJ>11222333000181</CNPJ></interm></DPS></NFSe>';
    expect(ehTomado(x, '11222333000181')).toBe(false);
  });
});
