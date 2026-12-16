import { describe, expect, it } from 'vitest';
import { ehCcmei, lerCcmei } from './ccmei';
import { lerCartaoCnpj } from './cartaoCnpj';

// um CCMEI inventado, no formato que o PDF da Receita dá (uma linha por linha da página)
const CCMEI = [
  'Certificado da Condição de',
  'Microempreendedor Individual',
  'Empresário(a)',
  'Nome Civil CPF',
  'FULANO DE TAL 123.456.789-09',
  'CNPJ Data de Abertura',
  '12.345.678/0001-90 16/11/2026',
  'Nome Empresarial',
  '12.345.678 FULANO DE TAL',
  'Capital Social',
  '1,00',
  'Situação Cadastral Vigente Data da Situação Cadastral',
  'ATIVA 16/11/2026',
  'Endereço Comercial',
  'CEP Logradouro Número',
  '39550-000 AVENIDA BRASIL 10',
  'Bairro Munícipio UF',
  'CENTRO TAIOBEIRAS MG',
  'Situação Atual',
  'Enquadrado na condição de MEI',
  'Ocupação Principal',
  'Marceneiro(a) sob encomenda ou não, independente',
  'Atividade Principal (CNAE)',
  '3101-2/00 - Fabricação de móveis com predominância de madeira',
].join('\n');

describe('CCMEI', () => {
  it('lê o CNPJ, o nome empresarial, o regime MEI, a abertura, a situação, a UF, o CNAE e o dono', () => {
    expect(lerCcmei(CCMEI)).toEqual({
      cnpj: '12345678000190', razaoSocial: '12.345.678 FULANO DE TAL', fantasia: '', situacao: 'ATIVA', regime: 'MEI',
      cnae: '31.01-2-00', cnaeDescricao: 'Fabricação de móveis com predominância de madeira', municipio: '', uf: 'MG', abertura: '2026-11-16',
      endereco: null, nomeCivil: 'FULANO DE TAL', cpf: '123.456.789-09', ocupacao: 'Marceneiro(a) sob encomenda ou não, independente',
    });
  });
  it('não confunde com o cartão CNPJ nem com outro PDF', () => {
    expect(ehCcmei('COMPROVANTE DE INSCRIÇÃO E DE SITUAÇÃO CADASTRAL 12.345.678/0001-90')).toBe(false);
    expect(lerCcmei('um extrato qualquer 12.345.678/0001-90')).toBeNull();
    expect(lerCartaoCnpj(CCMEI)).toBeNull();
  });
});
