import { describe, expect, it } from 'vitest';
import { anotacaoDaResposta, anotacaoDoDocumento, contaDaAnotacao, dataDaAnotacao } from './anotacao';

const contas = [
  { codigo: '5', nome: 'Caixa' },
  { codigo: '8', nome: 'Banco do Brasil S/A' },
  { codigo: '9', nome: 'Sicoob Credinor' },
];

describe('a anotação à mão (o Claude do PC)', () => {
  it('entende o JSON, com ou sem texto em volta', () => {
    expect(anotacaoDaResposta('{"anotacao": "PG BB 02/10/26", "banco": "BB", "dia": "02/10/26"}')).toEqual({ texto: 'PG BB 02/10/26', banco: 'BB', dia: '02/10/26' });
    expect(anotacaoDaResposta('```json\n{"anotacao": null, "banco": null, "dia": null}\n```')).toEqual({ texto: '', banco: '', dia: '' });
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
    const nota = { texto: 'PG', banco: '', dia: '' };
    const boleto = { texto: 'PG Sicoob 05/10', banco: 'Sicoob', dia: '05/10' };
    expect(anotacaoDoDocumento([nota, boleto])).toEqual(boleto);
    expect(anotacaoDoDocumento([{ texto: 'PG Sicoob', banco: 'Sicoob', dia: '' }, { texto: '05/10', banco: '', dia: '05/10' }])).toEqual({ texto: 'PG Sicoob · 05/10', banco: 'Sicoob', dia: '05/10' });
    expect(anotacaoDoDocumento([null, { texto: '', banco: '', dia: '' }])).toBeNull();
  });
});
