import { describe, expect, it } from 'vitest';
import { crcDoPix, pixDoTexto, pixQueVale, podeMandarPix } from './pixDaGuia';

const campo = (n: string, v: string) => n + String(v.length).padStart(2, '0') + v;
const montar = ({ valor = '', moeda = '986', gui = 'br.gov.bcb.pix' } = {}) => {
  const s = campo('00', '01') + campo('01', '12') + campo('26', campo('00', gui) + campo('25', 'pix.exemplo.invalid/guia/1')) + campo('52', '0000') + campo('53', moeda)
    + (valor && campo('54', valor)) + campo('58', 'BR') + campo('59', 'ESTADO DE MINAS GERAIS') + campo('60', 'BELO HORIZONTE') + campo('62', campo('05', '***')) + '6304';
  return s + crcDoPix(s);
};

describe('o Pix da guia', () => {
  it('a conta do CRC é a do Banco Central', () => { expect(crcDoPix('123456789')).toBe('29B1'); });
  it('aceita com o valor da guia, sem valor no QR e com o endereço em maiúsculas', () => {
    expect(pixQueVale(montar({ valor: '1102.94' }), 1102.94)).toEqual({ pix: montar({ valor: '1102.94' }) });
    expect(pixQueVale(montar(), 503.1)).toEqual({ pix: montar() });
    expect(pixQueVale(montar({ gui: 'BR.GOV.BCB.PIX' }), 10).pix).not.toBe('');
  });
  it('recusa o valor diferente, o código estragado, outra moeda e o QR que não é Pix', () => {
    expect(pixQueVale(montar({ valor: '1102.94' }), 1102.95)).toEqual({ pix: '', falta: 'valor' });
    expect(pixQueVale(montar({ valor: 'abc' }), 10)).toEqual({ pix: '', falta: 'valor' });
    expect(pixQueVale(montar().replace('MINAS', 'MINAZ'), 10)).toEqual({ pix: '', falta: 'sem' });
    expect(pixQueVale(montar().slice(0, -6), 10)).toEqual({ pix: '', falta: 'sem' });
    expect(pixQueVale(montar({ moeda: '840' }), 10)).toEqual({ pix: '', falta: 'sem' });
    expect(pixQueVale(montar({ gui: 'com.outro.cartao' }), 10)).toEqual({ pix: '', falta: 'sem' });
    expect(pixQueVale('https://www.exemplo.invalid/consulta?chave=123', 10)).toEqual({ pix: '', falta: 'sem' });
    expect(pixQueVale(undefined, 10)).toEqual({ pix: '', falta: 'sem' });
  });
});

describe('o Pix no robô', () => {
  it('acha o código no texto do PDF, inteiro ou quebrado em linhas', () => {
    const pix = montar({ valor: '1102.94' });
    expect(pixDoTexto('Pague com Pix\n' + pix + '\nAutenticação', 1102.94)).toBe(pix);
    expect(pixDoTexto('x ' + pix.slice(0, 60) + '\n' + pix.slice(60) + '\nfim', 1102.94)).toBe(pix);
    expect(pixDoTexto('sem código nenhum 000201', 1102.94)).toBe('');
    expect(pixDoTexto(pix, 10)).toBe('');
  });
  it('dois códigos diferentes: nenhum', () => {
    expect(pixDoTexto(montar({ valor: '10.00' }) + '\n' + montar(), 10)).toBe('');
  });
  it('só antes de vencer, contando o dia de Brasília', () => {
    const noite = Date.parse('2026-12-29T01:00:00Z'); // 28/12, 22h em Brasília
    expect(podeMandarPix({ valor: 10, vencimento: '28/12/2026' }, noite)).toBe(true);
    expect(podeMandarPix({ valor: 10, vencimento: '27/12/2026' }, noite)).toBe(false);
    expect(podeMandarPix({ valor: 0, vencimento: '30/12/2026' }, noite)).toBe(false);
    expect(podeMandarPix({ valor: 10, vencimento: '' }, noite)).toBe(false);
  });
});
