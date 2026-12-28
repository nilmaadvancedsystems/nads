import { describe, expect, it } from 'vitest';
import {
  chaveValida, cnpjsComLetrasNoTexto, cnpjValido, cpfValido, documentoComPontuacao, documentoDigitado, documentoValido, ehChave,
  emissorDaChave, limparChave, limparDocumento, mascaraDocumento, raizDoCnpj,
} from './documento';

const LETRAS = '12ABC34501DE35'; // o exemplo da Receita
const CHAVE_LETRAS = '31261212ABC34501DE35550010000001231123456782';
const CHAVE_NUMEROS = '31261211222333000181550010000001231123456781';

describe('CNPJ com letras', () => {
  it('confere os exemplos da Receita e recusa o verificador errado', () => {
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true);
    expect(cnpjValido('00.000.000/E08G-12')).toBe(true); // o primeiro emitido: só a filial tem letra
    expect(cnpjValido('12.abc.345/01de-35')).toBe(true);
    expect(cnpjValido('12.ABC.345/01DE-36')).toBe(false);
    expect(documentoValido(LETRAS)).toBe(true);
  });
  it('limpa com e sem pontuação, em maiúsculas', () => {
    for (const v of ['12.ABC.345/01DE-35', ' 12.abc.345/01de-35 ', 'CNPJ: 12.ABC.345/01DE-35', LETRAS]) expect(limparDocumento(v)).toBe(LETRAS);
  });
  it('mostra, dá a raiz e a máscara enquanto digita', () => {
    expect(documentoComPontuacao(LETRAS)).toBe('12.ABC.345/01DE-35');
    expect(raizDoCnpj(LETRAS)).toBe('12ABC345');
    expect(['1', '12', '12a', '12abc3', '12abc34501', '12abc34501de3', '12abc34501dexx35', '12abc34501de3599'].map(mascaraDocumento))
      .toEqual(['1', '12', '12.A', '12.ABC.3', '12.ABC.345/01', '12.ABC.345/01DE-3', '12.ABC.345/01DE-35', '12.ABC.345/01DE-35']);
  });
  it('a máscara do que já está com máscara é ela mesma', () => {
    for (const v of ['12.ABC.345/01DE-35', '11.222.333/0001-81', '529.982.247-25']) expect(mascaraDocumento(v)).toBe(v);
  });
  it('o digitado com o verificador errado mantém as letras, para o erro certo', () => {
    expect(documentoDigitado('12.ABC.345/01DE-36')).toBe('12ABC34501DE36');
    expect(limparDocumento('12.ABC.345/01DE-36')).not.toMatch(/[A-Z]/);
  });
  it('com o verificador errado, os números que sobram não viram CPF', () => {
    expect(documentoValido('12.ABC.579/4353-79')).toBe(false);
    expect(cpfValido('CPF 529.982.247-25')).toBe(true);
  });
  it('acha o pontuado colado na palavra vizinha', () => {
    expect(cnpjsComLetrasNoTexto('CNPJ12.ABC.345/01DE-35CENTRO').map(a => a.cnpj)).toEqual([LETRAS]);
    expect(cnpjsComLetrasNoTexto('912.ABC.345/01DE-35')).toEqual([]);
  });
  it('acha no texto, com a posição, e não confunde com palavra ou com CNPJ de número', () => {
    const t = 'PIX RECEBIDO FULANO LTDA 12.ABC.345/01DE-35 ref 11.222.333/0001-81';
    expect(cnpjsComLetrasNoTexto(t)).toEqual([{ cnpj: LETRAS, inicio: 25, fim: 43 }]);
    expect(cnpjsComLetrasNoTexto('pago ' + LETRAS + '.')).toHaveLength(1);
    expect(cnpjsComLetrasNoTexto('TRANSFERENCIA12 PAGAMENTOLUZ10 X' + LETRAS)).toEqual([]);
  });
});

describe('o que não tem letra segue como antes', () => {
  it('só os números', () => {
    for (const v of ['11.222.333/0001-81', '529.982.247-25', 'MARIA 123', 'CPF: 529.982.247-25', '', null, undefined, 11222333000181, '1.234']) {
      expect(limparDocumento(v)).toBe(String(v ?? '').replace(/\D/g, ''));
    }
  });
  it('confere e mostra', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cnpjValido('11.111.111/1111-11')).toBe(false);
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(documentoComPontuacao('11222333000181')).toBe('11.222.333/0001-81');
    expect(documentoComPontuacao('52998224725')).toBe('529.982.247-25');
    expect(documentoComPontuacao('123')).toBe('123');
    expect(raizDoCnpj('52998224725')).toBe('');
  });
  it('a máscara do CPF e do CNPJ', () => {
    expect(['529', '5299', '52998224725', '112223330001', '11222333000181'].map(mascaraDocumento))
      .toEqual(['529', '529.9', '529.982.247-25', '11.222.333/0001', '11.222.333/0001-81']);
  });
});

describe('a chave de acesso', () => {
  it('com letras no CNPJ do emissor', () => {
    expect(limparChave('NFe' + CHAVE_LETRAS)).toBe(CHAVE_LETRAS);
    expect(limparChave(CHAVE_LETRAS.replace(/(.{4})/g, '$1 '))).toBe(CHAVE_LETRAS);
    expect(chaveValida(CHAVE_LETRAS)).toBe(true);
    expect(chaveValida(CHAVE_LETRAS.slice(0, 43) + '3')).toBe(false);
    expect(emissorDaChave(CHAVE_LETRAS)).toBe(LETRAS);
  });
  it('só de números, como antes', () => {
    expect(limparChave('NFe' + CHAVE_NUMEROS)).toBe(CHAVE_NUMEROS);
    expect(chaveValida(CHAVE_NUMEROS)).toBe(true);
    expect(emissorDaChave(CHAVE_NUMEROS)).toBe('11222333000181');
    expect(ehChave('123')).toBe(false);
  });
});
