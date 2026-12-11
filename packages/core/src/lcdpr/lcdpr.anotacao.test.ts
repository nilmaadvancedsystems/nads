import { describe, expect, it } from 'vitest';
import { anotacaoDaResposta, anotacaoDoDocumento, completarPagina, contaDaAnotacao, dataDaAnotacao, impressoDaResposta } from './anotacao';
import { lerPagina, linhaDaConta } from './papel';

const contas = [
  { codigo: '5', nome: 'Caixa' },
  { codigo: '8', nome: 'Banco do Brasil S/A' },
  { codigo: '9', nome: 'Sicoob Credinor' },
];

describe('a anotação à mão (o Claude do PC)', () => {
  it('entende o JSON, com ou sem texto em volta', () => {
    expect(anotacaoDaResposta('{"anotacao": "PG BB 02/10/26", "banco": "BB", "dia": "02/10/26", "certeza": "alta"}')).toEqual({ texto: 'PG BB 02/10/26', banco: 'BB', dia: '02/10/26', certa: true });
    expect(anotacaoDaResposta('```json\n{"anotacao": null, "banco": null, "dia": null}\n```')).toEqual({ texto: '', banco: '', dia: '', certa: false });
    expect(anotacaoDaResposta('não achei')).toBeNull();
  });

  it('acha a conta do banco escrito', () => {
    expect(contaDaAnotacao('BB', contas)).toBe('8');
    expect(contaDaAnotacao('Sicoob', contas)).toBe('9');
    expect(contaDaAnotacao('Pix/Sicoob', contas)).toBe('9');
    expect(contaDaAnotacao('Dinheiro', contas)).toBe('5');
    expect(contaDaAnotacao('Bradesco', contas)).toBe('');
    expect(contaDaAnotacao('', contas)).toBe('');
  });

  it('a data ganha o ano pela nota', () => {
    expect(dataDaAnotacao('06/10', '2026-10-05', '2026-12-10')).toBe('2026-10-06');
    expect(dataDaAnotacao('02/10/26', '2026-10-01', '2026-12-10')).toBe('2026-10-02');
    expect(dataDaAnotacao('', '2026-10-01', '2026-12-10')).toBe('');
  });

  it('o documento usa a primeira página que diz o banco e o dia; senão junta o que tiver', () => {
    const nota = { texto: 'PG', banco: '', dia: '', certa: true };
    const boleto = { texto: 'PG Sicoob 05/10', banco: 'Sicoob', dia: '05/10', certa: true };
    expect(anotacaoDoDocumento([nota, boleto])).toEqual(boleto);
    expect(anotacaoDoDocumento([{ texto: 'PG Sicoob', banco: 'Sicoob', dia: '', certa: true }, { texto: '05/10', banco: '', dia: '05/10', certa: true }])).toEqual({ texto: 'PG Sicoob · 05/10', banco: 'Sicoob', dia: '05/10', certa: true });
    expect(anotacaoDoDocumento([null, { texto: '', banco: '', dia: '', certa: true }])).toBeNull();
  });

  it('a leitura incerta não completa a certa', () => {
    const certa = { texto: 'PG Sicoob', banco: 'Sicoob', dia: '', certa: true };
    const incerta = { texto: 'PG 5/10/2026', banco: '', dia: '5/10/2026', certa: false };
    expect(anotacaoDoDocumento([incerta, certa])).toEqual(certa);
    expect(anotacaoDoDocumento([incerta])).toEqual(incerta);
  });
});

describe('o impresso (o Claude do PC)', () => {
  const pagina = lerPagina('DANFE\nN 47288', { arquivo: 'a.pdf', pagina: 7 });
  const bamaq = JSON.stringify({ anotacao: 'PG SICOOB 05/10', banco: 'Sicoob', dia: '05/10', certeza: 'alta', tipo: 'NF-e', chave: '3126 1018 2099 6500 0316 5500 1000 0472 8810 3880 2983', linha: null, cnpj: '18209965000316', emitente: 'BAMAQ SA', numero: '47288', valor: 1464.25, emissao: '2026-10-05', vencimento: '2026-10-07', referencia: null });

  it('completa a página que o OCR não leu', () => {
    expect(pagina).toMatchObject({ chave: '', valor: 0, documentos: [] });
    expect(completarPagina(pagina, impressoDaResposta(bamaq))).toMatchObject({ tipo: 'NF-e', chave: '31261018209965000316550010000472881038802983', documentos: ['18209965000316'], numero: '47288', valor: 1464.25, emissao: '2026-10-05', vencimento: '', emitente: 'BAMAQ SA' });
  });

  it('a chave e o CNPJ com o dígito errado não valem; o robô de antes (só a anotação) não muda nada', () => {
    const errada = impressoDaResposta(bamaq.replace('2983"', '2984"').replace('18209965000316', '18209965000317'));
    expect(errada).toMatchObject({ chave: '', cnpj: '', valor: 1464.25 });
    expect(impressoDaResposta('{"anotacao": null, "banco": null, "dia": null}')).toBeNull();
    expect(completarPagina(pagina, null)).toBe(pagina);
  });

  it('o boleto: a linha digitável diz o valor e o vencimento; o produtor não é o emitente', () => {
    const i = impressoDaResposta(JSON.stringify({ tipo: 'Boleto', linha: '40192.02623 75000.000002 00001.971340 1 15930000050001', cnpj: '42460727615', valor: 5, emitente: 'Aegro' }));
    expect(completarPagina(lerPagina('x', { arquivo: 'a', pagina: 1 }), i, '424.607.276-15')).toMatchObject({ tipo: 'Boleto', valor: 500.01, vencimento: '2026-10-08', documentos: [], linha: '40192026237500000000200001971340115930000050001' });
    expect(impressoDaResposta(JSON.stringify({ tipo: 'Boleto', linha: '40192.02624 75000.000002 00001.971340 1 15930000050001' }))?.linha).toBe('');
  });
});

describe('a linha da conta de consumo', () => {
  it('acha o código de arrecadação e o valor', () => {
    expect(linhaDaConta('83660000001-5 23450138000-1 00000000000-0 12345678901-2')).toEqual({ linha: '83660000001234501380000000000000012345678901', valor: 123.45 });
  });
});
