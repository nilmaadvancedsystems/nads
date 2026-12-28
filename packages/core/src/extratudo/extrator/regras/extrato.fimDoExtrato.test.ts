import { describe, expect, it } from 'vitest';
import { anoDoTexto, extratoDoPdf, type ItemDeTexto } from './extrato';

const t = (texto: string, x: number, y: number): ItemDeTexto => ({ texto, x, y, largura: texto.length * 4.6 });
const ler = (...paginas: ItemDeTexto[][]) => extratoDoPdf(paginas, 'banco', 2026).lancamentos.map(l => [l.data, l.valor, l.historico]);

describe('o ano do extrato (28/12/2026, na 289)', () => {
  const pix = 'Pagto Fulano REF Dez2025\n'.repeat(9);
  it('o período do cabeçalho vale mais que o "REF Dez2025" dos Pix', () => {
    expect(anoDoTexto('Periodo: 01/01/2026 -31/01/2026\n' + pix, 2026)).toBe(2026);
    expect(anoDoTexto('Período: 01/12/2025 até 31/12/2025\nemitido em 04/01/2026 04/01/2026', 2026)).toBe(2025);
  });
  it('o período que vira o ano, ou nenhum, segue pela contagem', () => {
    expect(anoDoTexto('Período: 15/12/2025 a 15/01/2026\n' + pix, 2026)).toBe(2025);
    expect(anoDoTexto(pix, 2026)).toBe(2025);
  });
});

describe('o fim do extrato (28/12/2026)', () => {
  it('BNB "no período": o aviso do rodapé não é o título da tabela, e o lançamento sozinho na última página fica', () => {
    const cab = [t('06/03/2026, 10:41', 24, 819.4), t('Internet Banking BNB', 306, 819.4)];
    const valor = (texto: string, x2: number, y: number) => ({ texto, x: x2 - 35, y, largura: 35 });
    const linha = (y: number, h: string, v: string, s: string) => [t('15/01/2026', 43, y), t(h, 98, y), t('1111', 208, y), valor(v, 316.2, y), valor(s, 373.5, y)];
    const p1 = [...cab, t('Data', 50, 640), t('Histórico', 110, 640), t('Documento', 208, 640), valor('Valor', 316.2, 640), valor('Saldo', 373.5, 640), ...linha(600, 'RESGATE', '100,00', '100,00'), ...linha(580, 'DEBITO PRINCIPAL', '- 80,00', '20,00')];
    const p2 = [...cab, ...linha(803.3, 'PREMIO SEGURO', '- 20,00', '0,00'), t('Detalhamento do Saldo', 161, 766),
      { texto: 'Os lançamentos a débito serão efetivados mediante existência de saldo na conta na', x: 42.7, y: 565.4, largura: 328.9 }];
    expect(ler(p1, p2)).toEqual([['2026-01-15', 10000, 'RESGATE 1111'], ['2026-01-15', -8000, 'DEBITO PRINCIPAL 1111'], ['2026-01-15', -2000, 'PREMIO SEGURO 1111']]);
  });
  it('Sicoob (SISBR): os lançamentos futuros não entram', () => {
    const p = [t('DATA', 20, 700), t('HISTÓRICO', 80, 700), t('VALOR', 250, 700), t('27/07', 20, 680), t('PIX RECEB.OUTRA IF', 80, 680), t('50,00C', 250, 680), t('27/07', 20, 660), t('SALDO DO DIA', 80, 660), t('50,00C', 250, 660),
      t('LANÇAMENTOS FUTUROS', 80, 400), t('DATA', 20, 380), t('HISTÓRICO', 80, 380), t('VALOR', 250, 380), t('03/08/26', 20, 360), t('DÉB.CONV.DEM.EMPRES', 80, 360), t('30,00D', 250, 360)];
    expect(ler(p)).toEqual([['2026-07-27', 5000, 'PIX RECEB.OUTRA IF']]);
    // dois extratos no mesmo PDF: o segundo entra
    const agosto = [t('EXTRATO CONTA CORRENTE', 80, 720), t('DATA', 20, 700), t('HISTÓRICO', 80, 700), t('VALOR', 250, 700), t('05/08', 20, 680), t('PIX RECEB.OUTRA IF', 80, 680), t('70,00C', 250, 680)];
    expect(ler(p, agosto).map(l => l[1])).toEqual([5000, 7000]);
  });
});
