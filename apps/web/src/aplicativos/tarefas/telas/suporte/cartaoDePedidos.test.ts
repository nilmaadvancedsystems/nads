// O aviso do canto do Nadszap só some quando o cartão dos pedidos está mesmo na tela.
import { expect, it } from 'vitest';
import { cartaoDePedidosAparece } from './AtendimentoDoZap';

it('desligado, sem pedido ou sem o WhatsApp, o cartão não aparece (e o aviso do canto fica)', () => {
  expect(cartaoDePedidosAparece(true, { disponivel: true, pedidos: [{}] })).toBe(true);
  expect(cartaoDePedidosAparece(false, { disponivel: true, pedidos: [{}] })).toBe(false);
  expect(cartaoDePedidosAparece(true, { disponivel: true, pedidos: [] })).toBe(false);
  expect(cartaoDePedidosAparece(true, { disponivel: false, pedidos: [{}] })).toBe(false);
});
