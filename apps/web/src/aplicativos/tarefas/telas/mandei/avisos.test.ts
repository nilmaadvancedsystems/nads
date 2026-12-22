import { mandei as m } from '@nads/core';
import { expect, it } from 'vitest';
import { avisoDoPedidoDeNovo, avisoDoTicketCriado, destinatario } from './avisos';

const ticket = (email: string, whatsapp = '') => ({ numero: 7, para: { nome: '', email, whatsapp } }) as unknown as m.Ticket;

it('com e-mail: está na fila, não "enviado"', () => {
  const a = avisoDoTicketCriado(ticket('a@b.com', '38999990000'));
  expect(a.tom).toBe('ok');
  expect(a.texto).toContain('está na fila');
  expect(a.titulo).not.toContain('enviado');
});

it('só com WhatsApp: vai por ele', () => {
  expect(avisoDoTicketCriado(ticket('', '38999990000')).texto).toContain('o WhatsApp para 38999990000 está na fila');
});

it('o destinatário na lista e no detalhe: o e-mail; sem ele, o WhatsApp', () => {
  expect(destinatario(ticket('a@b.com', '38999990000'))).toBe('a@b.com');
  expect(destinatario(ticket('', '38999990000'))).toBe('WhatsApp 38999990000');
  expect(destinatario(ticket(''))).toBe('');
});

it('sem e-mail e sem WhatsApp: avisa que nada sai', () => {
  expect(avisoDoTicketCriado(ticket(''))).toMatchObject({ tom: 'erro', titulo: expect.stringContaining('não enviado') });
  expect(avisoDoPedidoDeNovo(ticket(''), 1, '01/01/2027').tom).toBe('erro');
  expect(avisoDoPedidoDeNovo(ticket('a@b.com'), 2, '01/01/2027').texto).toContain('2 respostas voltam');
});
