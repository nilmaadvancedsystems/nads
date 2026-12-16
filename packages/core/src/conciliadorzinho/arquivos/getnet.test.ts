import { describe, expect, it } from 'vitest';
import { transacoesDaGetnet, type ItemDaGetnet } from './getnet';

const i = (s: string, x: number, y: number): ItemDaGetnet => ({ s, x, y });
const titulo = i('Extrato de Vendas Por Cartões - Detalhado', 62, 10);
// uma venda dos cartões como o PDF a traz: a faixa começa no x do "Data/Hora da Venda"
const venda = (x: number, o: { quando: string; bruto: string; taxa: string; liquido: string; status?: string }) => [
  i('Data/Hora da Venda', x, 637), i(o.quando, x + 19, 640), i('Status da', x, 579), i(o.status ?? 'Aprovada', x + 19, 579),
  i('Valor Bruto', x + 40, 476), i(o.bruto, x + 55, 479), i('Valor Taxa', x + 40, 559), i(o.taxa, x + 55, 563), i('Valor Líquido', x + 40, 630), i(o.liquido, x + 55, 637),
];
const pix = [
  i('Extrato de Vendas Pix - Detalhado', 62, 20), i('Status', 93, 790), i('Valor Venda', 96, 728), i('Data da', 93, 303),
  i('Paga', 189, 793), i('R$120,00', 189, 732), i('14/07/2026', 189, 298),
  i('Qr Code Expirado', 207, 774), i('R$295,06', 207, 732), i('26/08/2026', 207, 298),
];

describe('o extrato detalhado da Getnet em PDF', () => {
  it('lê só a venda aprovada e o Pix pago', () => {
    const tx = transacoesDaGetnet([[titulo,
      ...venda(85, { quando: '01/01/2026 06:52', bruto: 'R$100,00', taxa: '-R$1,30', liquido: 'R$98,70' }),
      ...venda(195, { quando: '02/01/2026 07:09', bruto: 'R$13,00', taxa: '-R$0,17', liquido: 'R$12,83', status: 'Negada' }),
    ], pix]);
    expect(tx.map(t => [t.data.getDate(), t.data.getMonth() + 1, t.bruto, t.taxa])).toEqual([[1, 1, 100, 1.3], [14, 7, 120, 0]]);
  });
  it('recusa o arquivo quando a venda não fecha, em vez de pular', () => {
    expect(() => transacoesDaGetnet([[titulo, ...venda(85, { quando: '01/01/2026 06:52', bruto: 'R$100,00', taxa: '-R$1,30', liquido: 'R$90,00' })]])).toThrow(/líquido/);
  });
  it('recusa outro PDF', () => expect(() => transacoesDaGetnet([[i('Nota fiscal', 1, 1)]])).toThrow(/Getnet/));
});
