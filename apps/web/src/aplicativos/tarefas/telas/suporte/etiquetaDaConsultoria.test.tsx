// @vitest-environment jsdom
// A etiqueta "Consultoria marcada" no atendimento (23/12/2026): só com a novidade ligada (o modo desenvolvedor) e só quando o
// resumo do robô diz que o cliente confirmou por escrito a consultoria.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PedidoDoCliente } from './AtendimentoDoZap';

let ligada = false;
vi.mock('../../../../comum/novidades', () => ({ useNovidade: (id: string) => id === 'consultoria-pelo-chat' && ligada }));
afterEach(cleanup);

type Aberta = Parameters<typeof PedidoDoCliente>[0]['c'];
const conversa = (pedido: string[]) => ({ atendimento: { aceitoPor: '', pedido, disse: '' } }) as unknown as Aberta;
const CONFIRMADA = 'Confirmou por escrito às 15h00 a consultoria sobre reforma tributária, em nome de Ana, prefere sexta à tarde, aceitou R$ 350,00';

it('fora do modo desenvolvedor o resumo fica como é hoje, sem a etiqueta', () => {
  ligada = false;
  render(<PedidoDoCliente c={conversa([CONFIRMADA])} />);
  expect(screen.queryByText(CONFIRMADA)).not.toBeNull();
  expect(screen.queryByText('Consultoria marcada')).toBeNull();
});

it('com a novidade, a consultoria confirmada ganha a etiqueta; a que ainda não confirmou, não', () => {
  ligada = true;
  render(<PedidoDoCliente c={conversa([CONFIRMADA])} />);
  expect(screen.queryByText('Consultoria marcada')).not.toBeNull();
  cleanup();
  render(<PedidoDoCliente c={conversa(['Quer marcar uma consultoria sobre reforma tributária, ainda não confirmou'])} />);
  expect(screen.queryByText('Consultoria marcada')).toBeNull();
});
