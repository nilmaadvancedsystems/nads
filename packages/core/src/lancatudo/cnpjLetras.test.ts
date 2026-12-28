// CNPJ com letras (desde 31/07/2026) no Lançatudo. Dados inventados.
import { describe, expect, it } from 'vitest';
import { lerComprovante } from './regras/comprovantes';
import { chaveDoFavorecido, documentoNoHistorico, ehDocumento, expressaoCasa, regraSugerida, semOPagador } from './regras/motor';
import { mesmaNota } from './regras/mudancas';

const CNPJ = '12ABC34501DE35';
const COM_PONTOS = '12.ABC.345/01DE-35';

describe('CNPJ com letras', () => {
  it('no histórico: acha o documento, com ou sem pontuação; o de número continua igual', () => {
    expect(documentoNoHistorico('PIX ENVIADO ' + COM_PONTOS)).toBe(CNPJ);
    expect(chaveDoFavorecido('PIX ' + CNPJ + ' FORNECEDOR')).toBe('doc:' + CNPJ);
    expect(documentoNoHistorico('PIX 11.222.333/0001-81')).toBe('11222333000181');
  });
  it('o CPF ou o CNPJ de número colado a letras continua sendo achado', () => {
    expect(documentoNoHistorico('PIX52998224725')).toBe('52998224725');
    expect(documentoNoHistorico('CPF:PIX52998224725 FULANO')).toBe('52998224725');
    expect(documentoNoHistorico('PIX11222333000181')).toBe('11222333000181');
    expect(documentoNoHistorico('PIX 529.982.247-25 E ' + CNPJ)).toBe('52998224725');
  });
  it('a mesma nota pela chave com letras', () => {
    const chave = '31261212ABC34501DE35550010000001231123456782';
    const n = { numero: '123', cnpj: CNPJ };
    expect(mesmaNota({ ...n, chave }, { ...n, numero: '0', cnpj: '', chave })).toBe(true);
    expect(mesmaNota({ ...n, chave }, { ...n, chave: '31261212ABC34501DE35550020000001231123456780' })).toBe(false);
    expect(mesmaNota({ ...n, chave }, { ...n, cnpj: COM_PONTOS })).toBe(true);
  });
  it('o da própria empresa não é o favorecido nem deixa pedaço no nome', () => {
    expect(chaveDoFavorecido('PIX ' + COM_PONTOS + ' LOJA ALFA', CNPJ)).toBe('nome:loja alfa');
    expect(semOPagador('Transferência Pix EMPRESA TESTE ' + COM_PONTOS + ' LOJA ALFA', CNPJ, 'EMPRESA TESTE LTDA')).toBe('Transferência Pix LOJA ALFA');
  });
  it('a regra pelo CNPJ casa com o histórico', () => {
    const r = regraSugerida({ historico: 'PIX ' + COM_PONTOS, valor: -1 });
    expect(r).toMatchObject({ tipo: 'favorecido', expressao: CNPJ });
    expect(ehDocumento(r)).toBe(true);
    expect(expressaoCasa(r, 'PAGTO ' + CNPJ)).toBe(true);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: COM_PONTOS }, 'PAGTO ' + COM_PONTOS)).toBe(true);
  });
  it('o comprovante traz o CNPJ com letras', () => {
    const c = lerComprovante('Comprovante de Pix\nData: 05/09/2026\nValor: R$ 1.250,00\nFavorecido: FORNECEDOR EXEMPLO LTDA\nCNPJ: ' + COM_PONTOS);
    expect(c).toMatchObject({ documento: CNPJ, favorecido: 'FORNECEDOR EXEMPLO LTDA' });
  });
});
