import { describe, expect, it } from 'vitest';
import { viaDoLote, viaEscolhida } from './viaDoLote';

describe('DP: por onde vai cada cliente do lote (08/12/2026)', () => {
  it('sem escolha, vale a Entrega do cliente, e só com a chave ligada', () => {
    expect(viaDoLote([''], 'WhatsApp', true)).toBe('whatsapp');
    expect(viaDoLote([undefined], 'WhatsApp', false)).toBe('email');
    expect(viaDoLote([], 'E-mail', true)).toBe('email');
  });
  it('a escolha vale sobre a Entrega, também para o arquivo que entrou depois', () => {
    expect(viaDoLote(['whatsapp', ''], 'E-mail', true)).toBe('whatsapp');
    expect(viaDoLote(['email'], 'WhatsApp', true)).toBe('email');
  });
  it('escolhas diferentes no mesmo cliente: e-mail', () => {
    expect(viaDoLote(['whatsapp', 'email'], 'WhatsApp', true)).toBe('email');
  });
  it('o que não é via não conta', () => {
    expect([viaEscolhida('whatsapp'), viaEscolhida('zap'), viaEscolhida(null)]).toEqual(['whatsapp', '', '']);
  });
});
