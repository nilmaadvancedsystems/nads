import { describe, expect, it } from 'vitest';
import { boletosEfiDoBanco, seloDoBoletoEfi } from './boletoEfi';

describe('o aviso de pagamento em dobro no boleto do Efí (28/12/2026)', () => {
  const lido = () => boletosEfiDoBanco({ '2026-10': { status: 'pago', valor: 500, vencimento: '2026-11-10', pagoEm: '2026-11-12', aviso: 'Possível pagamento em dobro.' } })!['2026-10'];
  it('é lido do banco', () => expect(lido().aviso).toBe('Possível pagamento em dobro.'));
  it('o selo pede para conferir', () => expect(seloDoBoletoEfi(lido())).toEqual({ rotulo: 'Pago em dobro? Conferir', tom: 'aviso', dica: 'Possível pagamento em dobro.' }));
  it('o boleto gravado sem aviso continua igual', () => expect(seloDoBoletoEfi({ ...lido(), aviso: undefined })).toEqual({ rotulo: 'Boleto pago em 12/11', tom: 'ok' }));
});
